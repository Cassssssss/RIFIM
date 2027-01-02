// Ouvre un cas dans PACS Cassou, le PACS qui tourne sur l'ordinateur de l'utilisateur.
// Son onglet demande les images une par une et cette page les lui donne : il ne reçoit ni connexion, ni titre du cas.
import axios from './axiosConfig';
import { caseName } from './caseList';

export const PACS_URL = process.env.REACT_APP_PACS_URL || 'http://127.0.0.1:8090';
const PATIENCE = 8000; // au-delà, le PACS n'est sans doute pas lancé

const fileOf = (url) => url.slice(url.lastIndexOf('/') + 1);

// shown : la séquence et la coupe regardées, pour retrouver la même image de l'autre côté.
// onProblem(message) : le PACS n'a pas pu s'ouvrir.
export const openInPacs = (caseDoc, shown, onProblem) => {
  const series = (caseDoc.folders || [])
    .filter(folder => caseDoc.images?.[folder]?.length)
    .map(folder => ({ nom: folder, images: caseDoc.images[folder].map(fileOf) }));
  const tab = window.open(`${PACS_URL}/#/rifim?de=${encodeURIComponent(window.location.origin)}`, '_blank');
  if (!tab) {
    onProblem('Le navigateur a bloqué l\'onglet du PACS. Autorise les fenêtres de ce site, puis réessaie.');
    return;
  }

  const giveImage = (port) => async ({ data }) => {
    if (data.fini) {
      window.removeEventListener('message', answer);
      port.close();
      return;
    }
    const { serie, image } = data;
    try {
      const params = { folder: series[serie].nom, file: series[serie].images[image], kind: 'image' };
      const { data: octets } = await axios.get(`/cases/${caseDoc._id}/pixels`, { params, responseType: 'arraybuffer' });
      port.postMessage({ serie, image, octets }, [octets]);
    } catch {
      port.postMessage({ serie, image }); // le PACS compte les images manquantes et propose de réessayer
    }
  };

  const silence = setTimeout(() => {
    onProblem('Le PACS ne répond pas. Lance « PACS Cassou » sur cet ordinateur, puis réessaie.');
  }, PATIENCE);

  // L'onglet se redit prêt s'il est rechargé : on lui redonne alors un canal neuf.
  function answer(event) {
    if (event.source !== tab || event.origin !== PACS_URL || event.data?.pacs !== 'pret') return;
    clearTimeout(silence);
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = giveImage(port1);
    const serie = Math.max(0, series.findIndex(({ nom }) => nom === shown.folder));
    const cas = { id: caseDoc._id, nom: caseName(caseDoc), series, serie, image: shown.index || 0 };
    tab.postMessage({ rifim: 'cas', cas }, PACS_URL, [port2]);
  }
  window.addEventListener('message', answer);
};
