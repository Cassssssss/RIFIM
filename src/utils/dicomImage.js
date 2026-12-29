// Lecture des DICOM et conversion en images, entièrement dans le navigateur.
// Seuls les pixels et leur géométrie sont envoyés au serveur : aucun nom, date de naissance ni IPP ne sort du poste.
import dicomParser from 'dicom-parser';
import { isImageFile } from './caseImport';
import { canCompress, densityName, drawSlice, encodeDensity, maskSlice, squarePixels } from './density';
import { WINDOWS } from './windowing';

const HEADER_BYTES = 256 * 1024;
const PIXEL_DATA = 'x7fe00010';

// ==================== EN-TÊTES ====================

const readText = (dataSet, tag) => {
  const element = dataSet.elements[tag];
  if (!element?.length) return '';
  const bytes = dataSet.byteArray.subarray(element.dataOffset, element.dataOffset + element.length);
  const utf8 = /192/.test(dataSet.string('x00080005') || '');
  return new TextDecoder(utf8 ? 'utf-8' : 'windows-1252').decode(bytes).replace(/\0/g, '').trim();
};

const readNumbers = (dataSet, tag) => (dataSet.string(tag) || '').split('\\').filter(Boolean).map(Number);

const readBValue = (dataSet) => {
  if (dataSet.elements.x00189087?.length === 8) return dataSet.double('x00189087');
  // Champs privés Siemens puis GE, utilisés avant la normalisation du b.
  const siemens = parseInt(dataSet.string('x0019100c'), 10);
  if (Number.isFinite(siemens)) return siemens;
  const ge = parseInt(dataSet.string('x00431039'), 10);
  return Number.isFinite(ge) ? ge % 100000 : NaN;
};

const parseHeader = async (file) => {
  const parse = async (blob) => dicomParser.parseDicom(new Uint8Array(await blob.arrayBuffer()), { untilTag: PIXEL_DATA });
  if (file.size > HEADER_BYTES) {
    try {
      const dataSet = await parse(file.slice(0, HEADER_BYTES));
      if (dataSet.elements[PIXEL_DATA]) return dataSet;
    } catch { /* En-tête plus long que prévu : on relit le fichier entier. */ }
  }
  return parse(file);
};

const isDicom = async (file) => {
  const magic = new Uint8Array(await file.slice(128, 132).arrayBuffer());
  return String.fromCharCode(...magic) === 'DICM';
};

const readItem = async ({ file, path }) => {
  if (!(await isDicom(file))) return isImageFile(path) ? { kind: 'image', file, path } : null;

  const dataSet = await parseHeader(file);
  const bits = dataSet.uint16('x00280100');
  // Comptes rendus, DICOMDIR, segmentations et doses de radiothérapie n'ont pas d'image affichable.
  if (!dataSet.elements[PIXEL_DATA] || !dataSet.uint16('x00280010') || (bits !== 8 && bits !== 16)) return null;

  return {
    kind: 'dicom',
    file,
    path,
    patient: `${readText(dataSet, 'x00100020')}|${readText(dataSet, 'x00100010')}`,
    studyUid: dataSet.string('x0020000d'),
    studyDate: dataSet.string('x00080020'),
    studyDescription: readText(dataSet, 'x00081030'),
    seriesUid: dataSet.string('x0020000e'),
    seriesNumber: dataSet.intString('x00200011') || 0,
    seriesDescription: readText(dataSet, 'x0008103e'),
    protocolName: readText(dataSet, 'x00181030'),
    instanceNumber: dataSet.intString('x00200013') || 0,
    modality: dataSet.string('x00080060') || '',
    sopClass: dataSet.string('x00080016'),
    burnedIn: dataSet.string('x00280301') === 'YES',
    position: readNumbers(dataSet, 'x00200032'),
    orientation: readNumbers(dataSet, 'x00200037'),
    frames: dataSet.intString('x00280008') || 1,
    pixels: dataSet.uint16('x00280010') * dataSet.uint16('x00280011'),
    bValue: readBValue(dataSet),
    echoTime: dataSet.floatString('x00180081'),
    temporalPosition: dataSet.intString('x00200100'),
    acquisitionNumber: dataSet.intString('x00200012')
  };
};

export const readFiles = async (files, onProgress) => {
  const results = new Array(files.length);
  const unreadable = [];
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < files.length) {
      const index = next;
      next += 1;
      try {
        results[index] = await readItem(files[index]);
      } catch (error) {
        unreadable.push(files[index].path);
      }
      done += 1;
      if (done % 10 === 0 || done === files.length) onProgress?.(done, files.length);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  const items = results.filter(Boolean);
  return { items, unreadable, ignored: files.length - items.length - unreadable.length };
};

// ==================== DÉCODAGE DES PIXELS ====================

const SYNTAX = {
  bigEndian: '1.2.840.10008.1.2.2',
  rle: '1.2.840.10008.1.2.5',
  jpeg: ['1.2.840.10008.1.2.4.50', '1.2.840.10008.1.2.4.51'],
  jpegLossless: ['1.2.840.10008.1.2.4.57', '1.2.840.10008.1.2.4.70'],
  jpegLs: ['1.2.840.10008.1.2.4.80', '1.2.840.10008.1.2.4.81'],
  jpeg2000: ['1.2.840.10008.1.2.4.90', '1.2.840.10008.1.2.4.91']
};

const encodedFrame = (dataSet, element, frame, frames) => {
  if (frames === 1) return dicomParser.readEncapsulatedPixelDataFromFragments(dataSet, element, 0, element.fragments.length);
  if (element.basicOffsetTable.length) return dicomParser.readEncapsulatedImageFrame(dataSet, element, frame);
  if (element.fragments.length === frames) return dicomParser.readEncapsulatedPixelDataFromFragments(dataSet, element, frame, 1);
  return dicomParser.readEncapsulatedImageFrame(dataSet, element, frame, dicomParser.createJPEGBasicOffsetTable(dataSet, element));
};

const toSamples = (bytes, info, swap = false) => {
  if (info.bits === 8 && !swap) return bytes;
  const copy = bytes.slice(0, bytes.length - (bytes.length % 2));
  if (swap) for (let i = 0; i < copy.length; i += 2) [copy[i], copy[i + 1]] = [copy[i + 1], copy[i]];
  return info.bits === 8 ? copy : new Uint16Array(copy.buffer);
};

// RLE DICOM : un segment par octet et par canal, octet de poids fort en premier.
const decodeRle = (bytes, info) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pixels = info.rows * info.columns;
  const bytesPerSample = info.bits / 8;
  const segments = view.getUint32(0, true);
  const output = new Uint8Array(pixels * info.channels * bytesPerSample);
  for (let segment = 0; segment < segments; segment += 1) {
    const channel = Math.floor(segment / bytesPerSample);
    const byteOffset = bytesPerSample - 1 - (segment % bytesPerSample);
    const end = segment + 1 < segments ? view.getUint32(4 * (segment + 2), true) : bytes.length;
    let input = view.getUint32(4 * (segment + 1), true);
    let pixel = 0;
    const write = (value) => {
      if (pixel < pixels) output[(pixel * info.channels + channel) * bytesPerSample + byteOffset] = value;
      pixel += 1;
    };
    while (input < end && pixel < pixels) {
      const count = view.getInt8(input);
      input += 1;
      if (count >= 0) {
        for (let i = 0; i <= count && input < end; i += 1, input += 1) write(bytes[input]);
      } else if (count !== -128) {
        for (let i = 0; i <= -count; i += 1) write(bytes[input]);
        input += 1;
      }
    }
  }
  return toSamples(output, info);
};

const codecs = {};
const loadCodec = (name, load) => {
  codecs[name] = codecs[name] || load().catch(error => {
    delete codecs[name];
    throw error;
  });
  return codecs[name];
};

const decodeWithCodec = (Decoder, bytes, info) => {
  const decoder = new Decoder();
  try {
    decoder.getEncodedBuffer(bytes.length).set(bytes);
    decoder.decode();
    const frame = decoder.getFrameInfo();
    const output = new Uint8Array(decoder.getDecodedBuffer());
    return toSamples(output, { ...info, bits: frame.bitsPerSample > 8 ? 16 : 8 });
  } finally {
    decoder.delete();
  }
};

const newCanvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });

const bitmapPixels = async (blob) => {
  const bitmap = await createImageBitmap(blob).catch(() => { throw new Error('Image illisible ou format non pris en charge'); });
  const canvas = newCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return { canvas, rgba: context.getImageData(0, 0, canvas.width, canvas.height).data };
};

// YBR_FULL_422 non compressé : deux pixels partagent la même couleur (Y1 Y2 Cb Cr).
const expand422 = (bytes, pixels) => {
  const output = new Uint8Array(pixels * 3);
  for (let i = 0; i < pixels; i += 1) {
    const pair = (i >> 1) * 4;
    output.set([bytes[pair + (i % 2)], bytes[pair + 2], bytes[pair + 3]], i * 3);
  }
  return output;
};

const decodeSamples = async (dataSet, info, frame) => {
  const element = dataSet.elements[PIXEL_DATA];
  const { syntax } = info;

  if (!element.encapsulatedPixelData) {
    const pixels = info.rows * info.columns;
    const is422 = info.photometric === 'YBR_FULL_422' && info.bits === 8;
    const size = pixels * (is422 ? 2 : info.channels) * (info.bits / 8);
    const start = element.dataOffset + frame * size;
    if (start + size > dataSet.byteArray.length) throw new Error('Fichier DICOM incomplet');
    const raw = dataSet.byteArray.subarray(start, start + size);
    if (is422) return expand422(raw, pixels);
    return toSamples(raw, info, syntax === SYNTAX.bigEndian && (info.bits === 16 || element.vr === 'OW'));
  }

  const bytes = encodedFrame(dataSet, element, frame, info.frames);
  if (syntax === SYNTAX.rle) return decodeRle(bytes, info);

  if (SYNTAX.jpeg.includes(syntax)) {
    // Le JPEG 12 bits (.51), rare, n'est pas lu par les navigateurs.
    const { rgba } = await bitmapPixels(new Blob([bytes], { type: 'image/jpeg' }));
    info.decodedColor = info.channels === 3;
    const samples = new Uint8Array(info.rows * info.columns * info.channels);
    for (let i = 0; i < info.rows * info.columns; i += 1) {
      for (let c = 0; c < info.channels; c += 1) samples[i * info.channels + c] = rgba[i * 4 + c];
    }
    return samples;
  }

  if (SYNTAX.jpegLossless.includes(syntax)) {
    const { Decoder } = await loadCodec('lossless', () => import('jpeg-lossless-decoder-js'));
    const decoded = new Decoder().decompress(bytes.buffer, bytes.byteOffset, bytes.length);
    return toSamples(new Uint8Array(decoded), info);
  }

  if (SYNTAX.jpegLs.includes(syntax)) {
    const charls = await loadCodec('charls', () => import('@cornerstonejs/codec-charls/decode').then(module => module.default()));
    return decodeWithCodec(charls.JpegLSDecoder, bytes, info);
  }

  if (SYNTAX.jpeg2000.includes(syntax)) {
    const openjpeg = await loadCodec('openjpeg', () => import('@cornerstonejs/codec-openjpeg/decode').then(module => module.default()));
    info.decodedColor = info.channels === 3;
    return decodeWithCodec(openjpeg.J2KDecoder, bytes, info);
  }

  throw new Error(`Compression DICOM non prise en charge (${syntax})`);
};

// ==================== MISE EN IMAGE ====================

// Les examens multi-coupes « enhanced » rangent ces valeurs dans des séquences imbriquées.
const functionalGroup = (dataSet, frame, sequence) => {
  const perFrame = dataSet.elements.x52009230?.items?.[frame]?.dataSet;
  const shared = dataSet.elements.x52009229?.items?.[0]?.dataSet;
  return (perFrame?.elements[sequence] || shared?.elements[sequence])?.items?.[0]?.dataSet;
};

const orNull = (values, length) => (values.length === length && values.every(Number.isFinite) ? values : null);

// Place de la coupe dans le patient, en millimètres. Sans elle, le MPR ne connaît pas l'écart entre les coupes.
const readGeometry = (dataSet, frame) => {
  const read = (sequence, tag, length) => orNull(readNumbers(functionalGroup(dataSet, frame, sequence) || dataSet, tag), length);
  const orientation = read('x00209116', 'x00200037', 6);
  let position = read('x00209113', 'x00200032', 3);
  if (position && orientation && dataSet.intString('x00280008') > 1 && !functionalGroup(dataSet, frame, 'x00209113')) {
    // Fichier multi-coupes ancien : une seule position, puis un décalage par coupe.
    const offsets = readNumbers(dataSet, 'x3004000c');
    const step = dataSet.floatString('x00180088');
    const shift = offsets.length ? offsets[frame] - offsets[0] : frame * step;
    const [a, b, c, d, e, f] = orientation;
    position = orNull([b * f - c * e, c * d - a * f, a * e - b * d].map((axis, i) => position[i] + axis * shift), 3);
  }
  return { position, orientation, spacing: read('x00289110', 'x00280030', 2) };
};

const readInfo = (dataSet, frame) => {
  const rescale = functionalGroup(dataSet, frame, 'x00289145') || dataSet;
  const voi = functionalGroup(dataSet, frame, 'x00289132') || dataSet;
  const geometry = readGeometry(dataSet, frame);
  const [rowSpacing, columnSpacing] = geometry.spacing || [];
  return {
    syntax: dataSet.string('x00020010'),
    rows: dataSet.uint16('x00280010'),
    columns: dataSet.uint16('x00280011'),
    channels: dataSet.uint16('x00280002') || 1,
    planar: dataSet.uint16('x00280006') === 1,
    photometric: dataSet.string('x00280004') || 'MONOCHROME2',
    bits: dataSet.uint16('x00280100'),
    bitsStored: dataSet.uint16('x00280101') || dataSet.uint16('x00280100'),
    signed: dataSet.uint16('x00280103') === 1,
    frames: dataSet.intString('x00280008') || 1,
    slope: rescale.floatString('x00281053') || 1,
    intercept: rescale.floatString('x00281052') || 0,
    center: voi.floatString('x00281050'),
    width: voi.floatString('x00281051'),
    aspect: rowSpacing > 0 && columnSpacing > 0 ? rowSpacing / columnSpacing : 1,
    geometry
  };
};

// Les bits au-delà de « bitsStored » contiennent parfois des annotations : on les retire.
const storedSamples = (samples, info) => {
  const shift = 32 - info.bitsStored;
  const values = new (info.signed ? Int16Array : Uint16Array)(info.rows * info.columns);
  for (let i = 0; i < values.length; i += 1) {
    values[i] = info.signed ? (samples[i] << shift) >> shift : (samples[i] << shift) >>> shift;
  }
  return values;
};

const automaticWindow = (samples, { slope, intercept }) => {
  const step = Math.max(1, Math.floor(samples.length / 20000));
  const sample = Float32Array.from({ length: Math.floor(samples.length / step) }, (_, i) => samples[i * step] * slope + intercept).sort();
  const low = sample[Math.floor(sample.length * 0.01)];
  const high = sample[Math.floor(sample.length * 0.995)];
  return { center: (low + high) / 2, width: Math.max(1, high - low) };
};

const paletteColors = (dataSet) => ['1', '2', '3'].map(channel => {
  const descriptor = `x0028110${channel}`;
  const data = dataSet.elements[`x0028120${channel}`];
  if (!data) throw new Error('Palette de couleurs manquante');
  const length = dataSet.uint16(descriptor, 0) || 65536;
  const wide = data.length >= length * 2;
  return {
    first: dataSet.uint16(descriptor, 1),
    values: Uint8Array.from({ length }, (_, i) => dataSet.byteArray[data.dataOffset + (wide ? i * 2 + 1 : i)])
  };
});

const paintColors = (dataSet, samples, info) => {
  const pixels = info.rows * info.columns;
  const image = new ImageData(info.columns, info.rows);
  const { data } = image;

  if (info.photometric === 'PALETTE COLOR') {
    const palette = paletteColors(dataSet);
    for (let i = 0; i < pixels; i += 1) {
      palette.forEach(({ first, values }, c) => {
        data[i * 4 + c] = values[Math.max(0, Math.min(values.length - 1, samples[i] - first))];
      });
      data[i * 4 + 3] = 255;
    }
    return image;
  }

  const isYbr = info.photometric.startsWith('YBR_FULL') && !info.decodedColor;
  const reduce = samples instanceof Uint16Array ? 2 ** Math.max(0, info.bitsStored - 8) : 1;
  const planar = info.planar && !dataSet.elements[PIXEL_DATA].encapsulatedPixelData;
  for (let i = 0; i < pixels; i += 1) {
    let [r, g, b] = planar
      ? [samples[i], samples[i + pixels], samples[i + 2 * pixels]]
      : [samples[i * 3], samples[i * 3 + 1], samples[i * 3 + 2]];
    if (isYbr) {
      const [y, cb, cr] = [r, g - 128, b - 128];
      [r, g, b] = [y + 1.402 * cr, y - 0.344136 * cb - 0.714136 * cr, y + 1.772 * cb];
    }
    data.set([r / reduce, g / reduce, b / reduce, 255], i * 4);
  }
  return image;
};

// Une boucle d'échographie relit le même fichier à chaque image : on garde le dernier en mémoire.
let lastFile = null;
const openFile = (file) => {
  if (lastFile?.file !== file) {
    const dataSet = file.arrayBuffer().then(buffer => dicomParser.parseDicom(new Uint8Array(buffer)));
    lastFile = { file, dataSet };
    dataSet.catch(() => { if (lastFile?.file === file) lastFile = null; });
  }
  return lastFile.dataSet;
};

const isColor = (info) => info.channels === 3 || info.photometric === 'PALETTE COLOR';

// Densités de la coupe, avec la fenêtre choisie à l'import. Vide pour une image en couleur.
const readDensity = async (dataSet, item, windowName) => {
  const info = readInfo(dataSet, item.frame);
  const decoded = await decodeSamples(dataSet, info, item.frame);
  if (isColor(info)) return { info, decoded, slice: null };
  const { rows, columns, slope, intercept, aspect, geometry } = info;
  const samples = storedSamples(decoded, info);
  const preset = WINDOWS[windowName];
  const chosen = [item.modality === 'CT' && preset, info].find(window => window?.width > 0 && Number.isFinite(window.center));
  const { center, width } = chosen || automaticWindow(samples, info);
  return { info, slice: { rows, columns, samples, slope, intercept, center, width, inverted: info.photometric === 'MONOCHROME1', aspect, ...geometry } };
};

const renderDicom = async (item, windowName) => {
  const dataSet = await openFile(item.file);
  const { info, decoded, slice } = await readDensity(dataSet, item, windowName);
  // Sur 8 bits, le JPG contient déjà tous les niveaux de gris : seule la position de la coupe mérite d'être gardée.
  if (slice) return { canvas: drawSlice(slice), slice: info.bitsStored > 8 || slice.position ? slice : null };

  const canvas = newCanvas(info.columns, info.rows);
  canvas.getContext('2d').putImageData(paintColors(dataSet, decoded, info), 0, 0);
  return { canvas: squarePixels(canvas, info.aspect), slice: null };
};

const render = async (item, { window = 'default', boxes = [] } = {}) => {
  const { canvas, slice } = item.kind === 'dicom' ? await renderDicom(item, window) : await bitmapPixels(item.file);
  const context = canvas.getContext('2d');
  context.fillStyle = '#000';
  boxes.forEach(({ x, y, width, height }) => {
    const left = Math.floor(x * canvas.width);
    const top = Math.floor(y * canvas.height);
    context.fillRect(left, top, Math.ceil((x + width) * canvas.width) - left, Math.ceil((y + height) * canvas.height) - top);
  });
  return { canvas, slice: slice && maskSlice(slice, boxes) };
};

// Rend une coupe telle qu'elle sera publiée, zones masquées comprises.
export const renderItem = async (item, options) => (await render(item, options)).canvas;

// Le passage par un canvas supprime aussi les métadonnées EXIF des JPG.
const canvasToFile = async (canvas, item, name) => {
  const isPng = item.kind === 'image' && /\.png$/i.test(item.path);
  const type = isPng ? 'image/png' : 'image/jpeg';
  const blob = await new Promise(resolve => { canvas.toBlob(resolve, type, 0.93); });
  if (!blob) throw new Error('Conversion de l\'image impossible');
  return new File([blob], `${name}.${isPng ? 'png' : 'jpg'}`, { type });
};

export const renderToFile = async (item, options, name) => canvasToFile(await renderItem(item, options), item, name);

// L'image à publier et, pour un DICOM, ses densités. Les deux fichiers portent le même nom.
export const renderForUpload = async (item, options, name) => {
  const { canvas, slice } = await render(item, options);
  if (!slice || !canCompress()) return { image: await canvasToFile(canvas, item, name) };
  const pairName = densityName(name, item.modality);
  return {
    image: await canvasToFile(canvas, item, pairName),
    density: new File([await encodeDensity(slice)], `${pairName}.bin`, { type: 'application/octet-stream' })
  };
};
