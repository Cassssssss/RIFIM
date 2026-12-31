// Filtres des questionnaires, partagés par les trois listes.
export const MODALITIES = ['Rx', 'TDM', 'IRM', 'Echo'];
export const SPECIALTIES = ['Cardiovasc', 'Dig', 'Neuro', 'ORL', 'Ostéo', 'Pedia', 'Pelvis', 'Séno', 'Thorax', 'Uro'];
export const LOCATIONS = [
  'Avant-pied', 'Bras', 'Bassin', 'Cheville', 'Coude', 'Cuisse', 'Doigts', 'Epaule',
  'Genou', 'Hanche', 'Jambe', 'Parties molles', 'Poignet', 'Rachis',
];

// « Épaule » et « Epaule » désignent la même étiquette.
export const normalize = (value) => String(value || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Un élément est retenu s'il porte TOUTES les étiquettes demandées et si la
// recherche se trouve dans son titre ou l'une de ses étiquettes.
export function matches(item, search, wantedTags = []) {
  const tags = (item.tags || []).map(normalize);
  const term = normalize(search);
  if (term && !normalize(item.title).includes(term) && !tags.some((t) => t.includes(term))) return false;
  return wantedTags.every((wanted) => tags.includes(normalize(wanted)));
}
