// La liste d'où l'on a ouvert un cas : elle donne le précédent, le suivant et le retour.
// Gardée pour cet onglet seulement, avec ses filtres et sa page.
const KEY = 'rifim.cases.list';
const VIEW = 'rifim.cases.view:';

export const LISTS = {
  '/cases-list': { label: 'Mes cas', url: '/cases/my?light=1' },
  '/public-cases': { label: 'Cas partagés', url: '/cases/public?light=1' },
};

const read = (key) => {
  try {
    return JSON.parse(sessionStorage.getItem(key));
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch { /* Sans stockage, on perd seulement le confort du retour. */ }
};

export const rememberList = (from, cases) => write(KEY, { from, ids: cases.map((item) => item._id || item) });

/** La liste retenue, si elle contient bien ce cas. */
export const recallList = (caseId) => {
  const list = read(KEY);
  return LISTS[list?.from] && Array.isArray(list.ids) && list.ids.includes(caseId) ? list : null;
};

export const rememberView = (from, view) => write(VIEW + from, view);
export const recallView = (from) => read(VIEW + from) || {};

/** « Cas 12 ». Le numéro ne change jamais et n'annonce pas le diagnostic. */
export const caseName = (item) => (item?.number ? `Cas ${item.number}` : 'Cas');
