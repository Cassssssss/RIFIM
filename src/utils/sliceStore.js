// Télécharge et garde en mémoire le contenu des coupes, pour le fenêtrage et le MPR.
// Rien n'est demandé tant que l'un des deux n'est pas utilisé : le défilement normal reste aussi léger qu'avant.
import axios from './axiosConfig';
import { canCompress, decodeDensity, hasDensity } from './density';

const PARALLEL = 8;
const MEMORY_LIMIT = 800e6; // octets

export const usesDensity = (url) => hasDensity(url) && canCompress();

// Un JPG n'a que 256 niveaux de gris, et sa position dans le patient est inconnue.
const decodeImage = async (buffer) => {
  const bitmap = await createImageBitmap(new Blob([buffer]));
  const { width: columns, height: rows } = bitmap;
  const canvas = Object.assign(document.createElement('canvas'), { width: columns, height: rows });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data } = context.getImageData(0, 0, columns, rows);
  const samples = new Uint8Array(rows * columns);
  for (let i = 0; i < samples.length; i += 1) samples[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2] + 0.5;
  return { rows, columns, samples, slope: 1, intercept: 0, center: 127.5, width: 255, inverted: false, aspect: 1, spacing: null, position: null, orientation: null };
};

const download = (caseId) => async (folder, url, asImage) => {
  const kind = usesDensity(url) && !asImage ? 'density' : 'image';
  const file = url.slice(url.lastIndexOf('/') + 1);
  const { data } = await axios.get(`/cases/${caseId}/pixels`, { params: { folder, file, kind }, responseType: 'arraybuffer' });
  // axiosConfig transforme les 404 en réponse vide : on la détecte ici.
  if (!(data instanceof ArrayBuffer)) throw new Error('Coupe introuvable');
  return kind === 'density' ? decodeDensity(data) : decodeImage(data);
};

export function createSliceStore(caseId, fetchSlice = download(caseId)) {
  const slices = new Map(); // de la moins récente à la plus récente
  const waiting = new Map(); // coupes demandées, pas encore reçues
  let urgent = []; // affichées ou nécessaires au volume
  let background = []; // préparées en avance
  let active = 0;
  let memory = 0;

  const remember = (key, slice) => {
    slices.set(key, slice);
    memory += slice.samples.byteLength;
    for (const [oldKey, old] of slices) {
      if (memory <= MEMORY_LIMIT || oldKey === key) break;
      slices.delete(oldKey);
      memory -= old.samples.byteLength;
    }
  };

  const pump = () => {
    while (active < PARALLEL) {
      const entry = urgent.shift() || background.shift();
      if (!entry) return;
      if (!entry.started) start(entry);
    }
  };

  const start = (entry) => {
    entry.started = true;
    active += 1;
    fetchSlice(entry.folder, entry.url, entry.asImage)
      .then(slice => { remember(entry.key, slice); entry.resolve(slice); }, entry.reject)
      .finally(() => { active -= 1; waiting.delete(entry.key); pump(); });
  };

  const peek = (url, asImage = false) => {
    const key = `${asImage}|${url}`;
    const slice = slices.get(key);
    if (slice) { slices.delete(key); slices.set(key, slice); }
    return slice;
  };

  const load = (folder, url, { asImage = false, ahead = false } = {}) => {
    const cached = peek(url, asImage);
    if (cached) return Promise.resolve(cached);
    const key = `${asImage}|${url}`;
    let entry = waiting.get(key);
    if (!entry) {
      entry = { key, folder, url, asImage, started: false };
      entry.promise = new Promise((resolve, reject) => Object.assign(entry, { resolve, reject }));
      entry.promise.catch(() => {}); // une coupe préparée en avance peut échouer sans que personne ne l'attende
      waiting.set(key, entry);
      if (ahead) background.push(entry);
    }
    if (!ahead && !entry.started) {
      background = background.filter(other => other !== entry);
      urgent.unshift(entry); // la dernière coupe demandée est celle que l'on regarde
    }
    pump();
    return entry.promise;
  };

  return {
    peek,
    load,
    // Prépare ces coupes, dans cet ordre, à la place de celles prévues auparavant.
    preload(folder, urls) {
      background.forEach(entry => waiting.delete(entry.key));
      background = [];
      urls.forEach(url => load(folder, url, { ahead: true }));
    },
    async loadAll(folder, urls, { asImage = false, onProgress, isCancelled = () => false } = {}) {
      const loaded = new Array(urls.length);
      let next = 0;
      let done = 0;
      const worker = async () => {
        while (next < urls.length && !isCancelled()) {
          const index = next;
          next += 1;
          loaded[index] = await load(folder, urls[index], { asImage });
          done += 1;
          onProgress?.(done);
        }
      };
      await Promise.all(Array.from({ length: PARALLEL }, worker));
      return loaded;
    },
    clear() {
      [...urgent, ...background].forEach(entry => waiting.delete(entry.key));
      urgent = [];
      background = [];
      slices.clear();
      memory = 0;
    }
  };
}
