// Densités d'origine d'une coupe DICOM, gardées à côté du JPG pour le vrai fenêtrage et le MPR.
// Une coupe = { rows, columns, samples, slope, intercept, center, width, inverted, aspect, spacing, position, orientation }.
// L'en-tête ne contient que cette géométrie : jamais de nom, de date ni d'identifiant.

// Le serveur range « nom.density.<id>.jpg » (l'image) à côté de « nom.density.<id>.bin » (ses densités).
const DENSITY_IMAGE = /\.density(-ct)?\.[^./]+\.jpg$/;
export const hasDensity = (url) => DENSITY_IMAGE.test(url || '');
export const isCtDensity = (url) => DENSITY_IMAGE.exec(url || '')?.[1] === '-ct';
export const densityName = (name, modality) => `${name}.density${modality === 'CT' ? '-ct' : ''}`;

export const canCompress = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

// ==================== FORMAT ====================

// Valeur attendue d'après les voisins (JPEG-LS) : l'écart est petit, donc il se compresse bien. Sans perte.
const predict = (samples, i, x, columns) => {
  if (i === 0) return 0;
  if (i < columns) return samples[i - 1];
  if (x === 0) return samples[i - columns];
  const left = samples[i - 1];
  const up = samples[i - columns];
  const corner = samples[i - columns - 1];
  if (corner >= Math.max(left, up)) return Math.min(left, up);
  if (corner <= Math.min(left, up)) return Math.max(left, up);
  return left + up - corner;
};

export const packSlice = ({ samples, ...header }) => {
  const json = JSON.stringify({ ...header, signed: samples instanceof Int16Array });
  const { length } = samples;
  const start = 4 + json.length;
  const bytes = new Uint8Array(start + length * 2);
  new DataView(bytes.buffer).setUint32(0, json.length, true);
  for (let i = 0; i < json.length; i += 1) bytes[4 + i] = json.charCodeAt(i);
  for (let i = 0, x = 0; i < length; i += 1) {
    const difference = ((samples[i] - predict(samples, i, x, header.columns)) << 16) >> 16;
    const folded = (difference << 1) ^ (difference >> 15);
    bytes[start + i] = folded;
    bytes[start + length + i] = folded >> 8;
    x = x + 1 === header.columns ? 0 : x + 1;
  }
  return bytes;
};

export const unpackSlice = (bytes) => {
  const headerLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const { signed, ...header } = JSON.parse(String.fromCharCode(...bytes.subarray(4, 4 + headerLength)));
  const length = header.rows * header.columns;
  const start = 4 + headerLength;
  if (bytes.length !== start + length * 2) throw new Error('Densités incomplètes');
  const samples = signed ? new Int16Array(length) : new Uint16Array(length);
  for (let i = 0, x = 0; i < length; i += 1) {
    const folded = bytes[start + i] | (bytes[start + length + i] << 8);
    samples[i] = predict(samples, i, x, header.columns) + ((folded >> 1) ^ -(folded & 1));
    x = x + 1 === header.columns ? 0 : x + 1;
  }
  return { ...header, samples };
};

const through = (bytes, transform) => new Response(new Blob([bytes]).stream().pipeThrough(transform));
export const encodeDensity = (slice) => through(packSlice(slice), new CompressionStream('gzip')).blob();
export const decodeDensity = async (buffer) => (
  unpackSlice(new Uint8Array(await through(buffer, new DecompressionStream('gzip')).arrayBuffer()))
);

// ==================== AFFICHAGE ====================

const newCanvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });

export const paintSlice = ({ samples, slope, intercept, inverted }, { center, width }, data) => {
  const scale = (slope * 255) / width;
  const offset = ((intercept - center) * 255) / width + 127.5;
  for (let i = 0; i < samples.length; i += 1) {
    const gray = Math.max(0, Math.min(255, samples[i] * scale + offset));
    const shade = inverted ? 255 - gray : gray;
    data[i * 4] = shade;
    data[i * 4 + 1] = shade;
    data[i * 4 + 2] = shade;
    data[i * 4 + 3] = 255;
  }
};

// Pixels non carrés (reconstructions) : on corrige pour ne pas écraser l'anatomie.
export const squarePixels = (canvas, aspect) => {
  if (Math.abs(aspect - 1) < 0.01) return canvas;
  const scaled = aspect > 1
    ? newCanvas(canvas.width, Math.round(canvas.height * aspect))
    : newCanvas(Math.round(canvas.width / aspect), canvas.height);
  scaled.getContext('2d').drawImage(canvas, 0, 0, scaled.width, scaled.height);
  return scaled;
};

export const drawSlice = (slice, window = slice) => {
  const image = new ImageData(slice.columns, slice.rows);
  paintSlice(slice, window, image.data);
  const canvas = newCanvas(slice.columns, slice.rows);
  canvas.getContext('2d').putImageData(image, 0, 0);
  return squarePixels(canvas, slice.aspect);
};

// Un nom masqué sur l'image doit l'être aussi dans les densités, sinon un autre fenêtrage le ferait réapparaître.
export const maskSlice = (slice, boxes) => {
  if (!boxes.length) return slice;
  const { rows, columns, inverted, slope } = slice;
  const samples = slice.samples.slice();
  const wantsHighest = Boolean(inverted) !== slope < 0;
  const black = samples.reduce((found, value) => (wantsHighest ? Math.max(found, value) : Math.min(found, value)));
  boxes.forEach(({ x, y, width, height }) => {
    const left = Math.max(0, Math.floor(x * columns));
    const right = Math.min(columns, Math.ceil((x + width) * columns));
    const bottom = Math.min(rows, Math.ceil((y + height) * rows));
    for (let row = Math.max(0, Math.floor(y * rows)); row < bottom; row += 1) {
      samples.fill(black, row * columns + left, row * columns + right);
    }
  });
  return { ...slice, samples };
};
