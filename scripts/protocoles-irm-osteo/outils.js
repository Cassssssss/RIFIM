// Petits raccourcis pour écrire les protocoles sans répéter la structure.
const { ARTICLES, IMAGES } = require('./images');

const image = (fichier, caption) => {
  if (!IMAGES[fichier]) throw new Error(`Image absente du registre : ${fichier}`);
  const [article, figure, views] = IMAGES[fichier];
  if (!ARTICLES[article]) throw new Error(`Article inconnu : ${article}`);
  const [credit, licence] = ARTICLES[article];
  return {
    url: `/protocols/msk/${fichier}.jpg`,
    views,
    caption,
    credit: `${credit}, ${figure}, image recadrée`,
    license: licence,
    source: `https://pmc.ncbi.nlm.nih.gov/articles/${article}/`,
  };
};

const VERSIONS = { r: 'rapide', i: 'intermediaire', l: 'ideale' };
const NOMS = { rapide: 'Rapide', intermediaire: 'Intermédiaire', ideale: 'Idéale' };

// versions({ rapide: … }, { rapide: … }) : quand la choisir, puis l'étude dont elle vient.
const versions = (textes, sources) => Object.entries(textes).map(([id, useWhen]) => {
  if (!sources[id]) throw new Error(`Version sans source : ${useWhen}`);
  return { id, name: NOMS[id], useWhen, basedOn: sources[id] };
});

// dans : les versions qui la comprennent (r, i, l). basedOn : l'étude qui la propose.
const sequence = (name, duration, dans, basedOn, reglages, justification, description = '', images = [], onlyIf = '') => ({
  name,
  duration,
  onlyIf,
  versions: dans.split('').map((c) => VERSIONS[c]),
  basedOn,
  technicalParameters: reglages,
  justification,
  description,
  images,
});

const ESSR = (feuille, titre) => ({
  title: `ESSR Sports Subcommittee, protocole IRM : ${titre}`,
  authors: 'European Society of Musculoskeletal Radiology',
  journal: 'ESSR',
  year: 2016,
  url: `https://www.essr.org/content-essr/uploads/2016/10/ESSR-MRI-Protocols-${feuille}.pdf`,
});

const ACR = (numero, titre, annee) => ({
  title: `Practice parameter, IRM : ${titre}`,
  authors: 'American College of Radiology et sociétés associées',
  journal: 'ACR',
  year: annee,
  url: `https://gravitas.acr.org/PPTS/GetDocumentView?docId=${numero}`,
});

const ref = (authors, title, journal, year, doi) => ({ title, authors, journal, year, url: `https://doi.org/${doi}` });

module.exports = { image, versions, sequence, ESSR, ACR, ref };
