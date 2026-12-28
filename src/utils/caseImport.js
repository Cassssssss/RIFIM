// Import d'un dossier d'examen : lecture du dossier déposé, puis tri en séquences.
// Ce fichier ne touche ni aux pixels (voir dicomImage.js) ni au réseau.

const IMAGE_EXTENSION = /\.(jpe?g|png|webp|gif|bmp)$/i;
const naturalOrder = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' }).compare;

// ==================== LECTURE DU DOSSIER ====================

const isSystemFile = (path) => path
  .split('/')
  .some(part => part.startsWith('.') || part === '__MACOSX' || part === 'Thumbs.db');

const readEntry = async (entry, parent, files) => {
  const path = parent ? `${parent}/${entry.name}` : entry.name;
  if (isSystemFile(path)) return;
  if (entry.isFile) {
    files.push({ file: await new Promise((resolve, reject) => entry.file(resolve, reject)), path });
    return;
  }
  const reader = entry.createReader();
  // readEntries ne renvoie que 100 éléments à la fois : on relit jusqu'à épuisement.
  for (;;) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) return;
    for (const child of batch) await readEntry(child, path, files);
  }
};

export const filesFromDrop = async (dataTransfer) => {
  // Les entrées doivent être lues avant le premier await : le navigateur les efface ensuite.
  const entries = Array.from(dataTransfer.items || [])
    .map(item => item.webkitGetAsEntry?.())
    .filter(Boolean);
  if (!entries.length) return filesFromInput(dataTransfer.files);
  const files = [];
  for (const entry of entries) await readEntry(entry, '', files);
  return files;
};

export const filesFromInput = (fileList) => Array.from(fileList)
  .map(file => ({ file, path: file.webkitRelativePath || file.name }))
  .filter(({ path }) => !isSystemFile(path));

export const isImageFile = (path) => IMAGE_EXTENSION.test(path);

// ==================== NOMS DE SÉQUENCES ====================

// Le nom sert de clé MongoDB et de morceau d'URL : on retire ce qui casserait l'un ou l'autre.
export const cleanName = (name) => String(name || '')
  .replace(/(\d)\.(\d)/g, '$1,$2')
  .replace(/\+/g, ' plus ')
  .replace(/&/g, ' et ')
  .replace(/[.$/\\#?%:*"<>|^]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 60)
  .trim();

export const uniqueNames = (names, taken = []) => {
  const used = new Set(taken);
  return names.map((name, index) => {
    const base = cleanName(name) || `Séquence ${index + 1}`;
    let candidate = base;
    for (let n = 2; used.has(candidate); n += 1) candidate = `${base} (${n})`;
    used.add(candidate);
    return candidate;
  });
};

// ==================== TRI DES DICOM ====================

const groupBy = (items, getKey) => {
  const groups = new Map();
  items.forEach(item => {
    const key = getKey(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  });
  return groups;
};

const isVector = (values, length) => values?.length === length && values.every(Number.isFinite);
const hasGeometry = (item) => isVector(item.position, 3) && isVector(item.orientation, 6);

const depth = ({ position, orientation: [a, b, c, d, e, f] }) => (
  position[0] * (b * f - c * e) + position[1] * (c * d - a * f) + position[2] * (a * e - b * d)
);

const sliceKey = (item) => [...item.position.map(v => v.toFixed(1)), ...item.orientation.map(v => v.toFixed(2))].join('|');
const byInstance = (a, b) => (a.instanceNumber - b.instanceNumber) || naturalOrder(a.path, b.path);

export const sortSlices = (items) => {
  const sorted = [...items].sort(byInstance);
  if (sorted.length < 2 || !sorted.every(hasGeometry)) return sorted;

  const reference = sorted[0].orientation;
  const sameOrientation = sorted.every(item => item.orientation.every((v, i) => Math.abs(v - reference[i]) < 0.02));
  const distinctPositions = new Set(sorted.map(sliceKey)).size === sorted.length;
  if (!sameOrientation || !distinctPositions) return sorted;

  // Tri selon la position réelle, dans le sens de lecture voulu par la console.
  const byDepth = [...sorted].sort((a, b) => depth(a) - depth(b));
  const rank = new Map(sorted.map((item, index) => [item, index]));
  const half = Math.floor(byDepth.length / 2);
  const meanRank = (part) => part.reduce((sum, item) => sum + rank.get(item), 0) / part.length;
  return meanRank(byDepth.slice(0, half)) > meanRank(byDepth.slice(-half)) ? byDepth.reverse() : byDepth;
};

// Une même série peut empiler plusieurs volumes (b0/b1000, échos, phases injectées).
const VOLUME_ATTRIBUTES = [
  ['bValue', value => `b${value}`],
  ['echoTime', (value, index) => `écho ${index + 1}`],
  ['temporalPosition', (value, index) => `phase ${index + 1}`],
  ['acquisitionNumber', (value, index) => `acquisition ${index + 1}`]
];
const MAX_VOLUMES = 8; // Au-delà (perfusion, fonctionnelle), découper rendrait la liste illisible.

const splitVolumes = (items) => {
  const whole = [{ suffix: '', items }];
  if (!items.every(hasGeometry) || new Set(items.map(sliceKey)).size === items.length) return whole;

  for (const [attribute, label] of VOLUME_ATTRIBUTES) {
    if (!items.every(item => Number.isFinite(item[attribute]))) continue;
    const groups = [...groupBy(items, item => item[attribute])].sort(([a], [b]) => a - b);
    const separates = groups.every(([, group]) => new Set(group.map(sliceKey)).size === group.length);
    if (groups.length > 1 && groups.length <= MAX_VOLUMES && separates) {
      return groups.map(([value, group], index) => ({ suffix: label(value, index), items: group }));
    }
  }
  return whole;
};

const SECONDARY_CAPTURE = '1.2.840.10008.5.1.4.1.1.7';

// Captures d'écran et rapports de dose portent très souvent le nom du patient dans l'image.
const identityRisk = (item) => {
  if (item.burnedIn || item.sopClass?.startsWith(SECONDARY_CAPTURE) || item.modality === 'SC'
    || /\b(dose|patient protocol)\b/i.test(item.seriesDescription || '')) return 'high';
  return item.modality === 'US' ? 'medium' : null;
};

const expandFrames = (item) => (
  item.frames > 1 ? Array.from({ length: item.frames }, (_, frame) => ({ ...item, frame })) : [{ ...item, frame: 0 }]
);

const dicomSeries = (items) => [...groupBy(items, item => item.seriesUid || item.path).values()]
  .sort(([a], [b]) => (
    naturalOrder(a.studyDate || '', b.studyDate || '')
    || naturalOrder(a.studyUid || '', b.studyUid || '')
    || (a.seriesNumber - b.seriesNumber)
  ))
  .flatMap(group => splitVolumes(group).map(({ suffix, items: volume }) => {
    const first = volume[0];
    const label = first.seriesDescription || first.protocolName || [first.modality, 'série', first.seriesNumber || ''].join(' ');
    const risk = volume.map(identityRisk).find(Boolean) || null;
    return {
      name: `${cleanName(label).slice(0, 48)} ${suffix}`,
      study: first.studyUid,
      studyLabel: first.studyDescription || '',
      modality: first.modality,
      risk,
      excluded: risk === 'high',
      items: sortSlices(volume).flatMap(expandFrames)
    };
  }));

// ==================== TRI DES JPG / PNG ====================

const directoryOf = (path) => path.split('/').slice(0, -1).join('/');
const prefixOf = (path) => path.split('/').pop().replace(/\.[^.]+$/, '').replace(/[\s_.()-]*\d*[\s)]*$/, '');

const imageSeries = (items) => {
  const directories = [...groupBy(items, item => directoryOf(item.path))].sort(([a], [b]) => naturalOrder(a, b));
  return directories.flatMap(([directory, files]) => {
    // Le dossier racine porte souvent le nom du patient : on ne le reprend jamais comme titre.
    const isRoot = directories.every(([other]) => !directory || other === directory || other.startsWith(`${directory}/`));
    const name = isRoot ? '' : directory.split('/').pop();
    const sorted = [...files].sort((a, b) => naturalOrder(a.path, b.path));

    // « T1_001, T1_002, T2_001… » en vrac : le préfixe sépare les séquences.
    const prefixes = [...groupBy(sorted, item => prefixOf(item.path))];
    const splits = prefixes.length > 1 && prefixes.every(([prefix, group]) => prefix && group.length > 1);
    const groups = splits ? prefixes : [['', sorted]];
    return groups.map(([prefix, group]) => ({
      name: [name, prefix].filter(Boolean).join(' '),
      study: null,
      studyLabel: '',
      modality: null,
      risk: null,
      excluded: false,
      items: group
    }));
  });
};

// ==================== ASSEMBLAGE ====================

let nextId = 0;
export const createSeries = (series) => {
  nextId += 1;
  return { window: 'default', boxes: [], ...series, id: `serie-${nextId}` };
};

export const buildSeries = (items, takenNames = []) => {
  const dicom = items.filter(item => item.kind === 'dicom');
  // Un CD d'examen contient aussi les icônes de sa visionneuse : le DICOM prime.
  const series = dicom.length ? dicomSeries(dicom) : imageSeries(items);
  const names = uniqueNames(series.map(({ name }) => name), takenNames);
  return series.map((entry, index) => createSeries({ ...entry, name: names[index] }));
};
