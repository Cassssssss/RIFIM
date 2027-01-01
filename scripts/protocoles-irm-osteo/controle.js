// Refuse un protocole dont une image ne montre pas sa séquence, ou dont une
// séquence ne dit pas quelle étude la propose. Lancé à chaque chargement (index.js).
const fs = require('fs');
const path = require('path');

const DOSSIER = path.resolve(__dirname, '../../public');

// Séquences qui réunissent plusieurs plans ou plusieurs contrastes : on les écrit en entier.
const COMPOSEES = {
  'Axial T1, puis T1 FS axial et sagittal après injection': ['axial T1', 'axial T1 FS (injecté)', 'sagittal T1 FS (injecté)'],
  'T1 FS après injection, sagittal et petit axe': ['sagittal T1 FS (injecté)', 'petit axe T1 FS (injecté)'],
  'T1 FS après injection, axial et grand axe': ['axial T1 FS (injecté)', 'coronal T1 FS (injecté)', 'sagittal T1 FS (injecté)'],
  'Axial T1 dynamique pendant l’injection': ['axial carte de perfusion'],
  'Axial diffusion': ['axial carte ADC et diffusion'],
};

const PLANS = [
  ['ABER', /^aber/i], ['radiaire', /^(coupes )?radiaire/i], ['grand axe', /^grand axe/i], ['petit axe', /^petit axe/i],
  ['semi-coronal', /^semi-coronal/i], ['semi-axial', /^semi-axial/i],
  ['coronal oblique', /^coronal oblique/i], ['sagittal oblique', /^sagittal oblique/i], ['axial oblique', /^axial oblique/i],
  ['coronal', /^coronal/i], ['sagittal', /^sagittal/i], ['axial', /^axial/i],
];

// « Coronal T2 FS (arthro) » → { plan, base: T2, FS, 3D, Dixon, injecte }
const lire = (texte) => ({
  plan: (PLANS.find(([, motif]) => motif.test(texte)) || [])[0],
  base: (texte.match(/STIR|DP|T1|T2\*|T2/) || [])[0],
  FS: /\bFS\b/.test(texte),
  volume: /\b3D\b/.test(texte),
  dixon: /Dixon/.test(texte),
  injecte: /après injection|\((injecté|arthro)\)/.test(texte),
  arthro: /\(arthro\)/.test(texte),
});

// À l'épaule, « coronal » et « coronal oblique » désignent la même coupe. Ailleurs, l'oblique change tout.
const plansAdmis = (sequence, protocole) => {
  const { plan } = lire(sequence.name);
  if (plan === 'grand axe' && /coronal|sagittal/i.test(sequence.technicalParameters.plane)) return ['coronal', 'sagittal'];
  if (/épaule/i.test(protocole.title) && /^(coronal|sagittal)/.test(plan)) return [plan, plan.split(' ')[0]];
  return [plan];
};

function montre(vignette, sequence, protocole) {
  if (vignette === 'placement des coupes') return true;
  const composee = COMPOSEES[sequence.name];
  if (composee) return composee.includes(vignette);
  const vue = lire(vignette);
  if (!plansAdmis(sequence, protocole).includes(vue.plan)) return false;
  // « Grand axe STIR ou T2 FS » : l'un ou l'autre suffit.
  return sequence.name.split(/ ou (?=STIR|T[12]|DP)/).map(lire).some((voulue) => {
    if (!voulue.base) return true; // la séquence n'impose que le plan
    return vue.base === voulue.base
      && vue.dixon === voulue.dixon
      && vue.volume === voulue.volume
      && (vue.FS === voulue.FS || (voulue.volume && !voulue.FS))
      && (voulue.injecte ? vue.injecte : !vue.injecte || vue.arthro);
  });
}

// Les études citées (« Patriat 2023 ») qui manquent dans la liste des références.
const etudesAbsentes = (texte, references) => (texte.match(/\p{Lu}[\p{L}-]+ (?:19|20)\d\d/gu) || []).filter((etude) => {
  const [nom, annee] = etude.split(' ');
  return !references.some((r) => String(r.year) === annee && (r.journal === nom || r.authors.split(/[\s,]/).includes(nom)));
});

// Renvoie la liste des défauts, vide si tout va bien.
function defauts(protocole) {
  const liste = [];
  // La version recommandée s'ouvre en premier : elle doit exister, et aucune autre ne doit se dire de routine.
  if (!protocole.versions.some((v) => v.id === protocole.defaultVersion)) liste.push(`${protocole.title} : aucune version recommandée`);
  protocole.versions.filter((v) => v.id !== protocole.defaultVersion && /routine|pour la plupart|pour tout le monde/i.test(v.useWhen))
    .forEach((v) => liste.push(`${protocole.title} : la version ${v.name} se présente comme la recommandée`));
  protocole.versions.forEach((version) => {
    etudesAbsentes(version.basedOn, protocole.references).forEach((etude) => liste.push(`${protocole.title}, version ${version.name} : ${etude} absente des références`));
  });
  // Une version plus complète reprend toutes les séquences de la précédente.
  protocole.sequences.forEach((sequence) => {
    const premiere = protocole.versions.findIndex((v) => sequence.versions.includes(v.id));
    protocole.versions.slice(premiere).filter((v) => !sequence.versions.includes(v.id))
      .forEach((v) => liste.push(`${protocole.title}, « ${sequence.name} » : absente de la version ${v.name}`));
  });
  protocole.sequences.forEach((sequence) => {
    const ou = `${protocole.title}, « ${sequence.name} »`;
    if (!/(19|20)\d\d/.test(sequence.basedOn || '')) liste.push(`${ou} : aucune étude citée`);
    etudesAbsentes(sequence.basedOn || '', protocole.references).forEach((etude) => liste.push(`${ou} : ${etude} absente des références`));
    sequence.images.forEach((image) => {
      if (!image.views.some((vignette) => montre(vignette, sequence, protocole))) liste.push(`${ou} : ${path.basename(image.url)} montre ${image.views.join(', ')}`);
      if (!fs.existsSync(path.join(DOSSIER, image.url))) liste.push(`${ou} : ${image.url} n'existe pas`);
    });
  });
  return liste;
}

module.exports = { defauts, montre };
