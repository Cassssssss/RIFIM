// Précharge les images d'un cas : la séquence ouverte d'abord, en partant de la coupe affichée,
// puis les autres séquences en arrière-plan.
const OPENED_LIMIT = 8;
const BACKGROUND_LIMIT = 4;

// Même fichier, servi par le CDN de DigitalOcean (inclus dans le forfait) : environ deux fois plus rapide.
export const toCdnUrl = (url) => url.replace(/^(https:\/\/[^./]+\.[^./]+)\.digitaloceanspaces\.com\//, '$1.cdn.digitaloceanspaces.com/');
export const toOriginUrl = (url) => url.replace('.cdn.digitaloceanspaces.com/', '.digitaloceanspaces.com/');

// Les coupes les plus proches d'abord : 5, 6, 4, 7, 3…
export const aroundIndex = (length, index) => (
  Array.from({ length }, (_, position) => position)
    .sort((a, b) => Math.abs(a - index) - Math.abs(b - index) || b - a)
);

export function createPreloader({ folders, imagesOf, onlyOpened = false }) {
  const images = new Map(); // garder les images en mémoire évite de les redemander au réseau
  const loading = new Set();
  let recent = [];
  let opened = [];
  let others = [];
  let urgent = null; // première coupe d'une séquence qu'on vient d'ouvrir : elle se télécharge seule
  let stopped = false;

  const cancel = (url) => {
    const image = images.get(url);
    image.onload = null;
    image.onerror = null;
    image.src = '';
    images.delete(url);
    loading.delete(url);
  };

  const pump = () => {
    while (!stopped) {
      const queue = opened.length ? opened : others;
      const limit = opened.length ? OPENED_LIMIT : BACKGROUND_LIMIT;
      if (!queue.length || loading.size >= (urgent ? 1 : limit)) return;
      const url = queue.shift();
      if (images.has(url)) continue;
      const image = new Image();
      const done = () => {
        loading.delete(url);
        if (url === urgent) urgent = null;
        pump();
      };
      image.onload = done;
      image.onerror = done;
      image.fetchPriority = 'low'; // la coupe affichée passe toujours devant
      images.set(url, image);
      loading.add(url);
      image.src = url;
    }
  };

  return {
    // visible : toutes les séquences à l'écran (vues double et quadruple), jamais interrompues.
    focus(folder, index, visible = [folder]) {
      if (stopped) return;
      const urls = imagesOf(folder).filter(Boolean);
      if (recent[0] !== folder) {
        // Une séquence qu'on ouvre récupère tout le débit : les téléchargements des autres sont interrompus.
        const wanted = new Set([...urls, ...visible.flatMap(imagesOf)]);
        if (urls.some(url => !images.has(url))) [...loading].filter(url => !wanted.has(url)).forEach(cancel);
        recent = [folder, ...recent.filter(name => name !== folder)];
        urgent = urls[index] && !images.has(urls[index]) ? urls[index] : null;
      }
      const rest = onlyOpened ? recent.slice(1) : [...recent.slice(1), ...folders.filter(name => !recent.includes(name))];
      opened = aroundIndex(urls.length, index).map(position => urls[position]).filter(url => !images.has(url));
      others = rest.flatMap(imagesOf).filter(url => url && !images.has(url));
      pump();
    },
    stop() {
      stopped = true;
      [...loading].forEach(cancel);
      images.clear();
    }
  };
}
