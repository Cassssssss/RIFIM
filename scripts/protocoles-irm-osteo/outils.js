// Petits raccourcis pour écrire les protocoles sans répéter la structure.

// Articles d'où viennent les images. Toutes sont sous licence ouverte.
const ARTICLES = {
  PMC13878395: ['Bahauddin R et al., Cureus 2026', 'CC BY 4.0'],
  PMC11463185: ['Al Mohammad B, Gharaibeh MA, Orthop Res Rev 2024', 'CC BY-NC 3.0'],
  PMC13136325: ['Ghosh T et al., Cureus 2026', 'CC BY 4.0'],
  PMC13424353: ['Nguyen JC et al., Skeletal Radiol 2026', 'CC BY 4.0'],
  PMC2627223: ['Moon SG et al., Korean J Radiol 2008', 'CC BY-NC 3.0'],
  PMC2627415: ['Chung HW et al., Korean J Radiol 2007', 'CC BY-NC 3.0'],
  PMC11280587: ['Albano D et al., Tomography 2024', 'CC BY 4.0'],
  PMC12037679: ['Shabshin G, Shabshin N, Orthopädie 2025', 'CC BY 4.0'],
  PMC11303481: ['Pogarell T et al., Skeletal Radiol 2024', 'CC BY 4.0'],
  PMC10899560: ['Yubran AP et al., Insights Imaging 2024', 'CC BY 4.0'],
  PMC13705889: ['Alexiev A et al., J Imaging 2026', 'CC BY 4.0'],
  PMC13502482: ['Shandilya D et al., Cureus 2026', 'CC BY 4.0'],
  PMC13627077: ['Chawanpaiboon P et al., Arthrosc Tech 2026', 'CC BY-NC 4.0'],
  PMC12104042: ['Jo CH et al., Clin Orthop Surg 2025', 'CC BY-NC 4.0'],
  PMC7419375: ['Schreinemachers SA et al., Skeletal Radiol 2009', 'CC BY-NC 2.0'],
  PMC4105815: ['Ogul H et al., Korean J Radiol 2014', 'CC BY-NC 3.0'],
  PMC13234013: ['Manral K et al., Emerg Radiol 2026', 'CC BY 4.0'],
  PMC12828184: ['Feeley SM et al., JSES Int 2025', 'CC BY 4.0'],
  PMC13320284: ['Atalay HÖ et al., Diagn Interv Radiol 2026', 'CC BY-NC 4.0'],
  PMC12585092: ['González-Gutiérrez O et al., Cureus 2025', 'CC BY 4.0'],
  PMC12922674: ['Hanff DF et al., J Belg Soc Radiol 2026', 'CC BY 4.0'],
  PMC13654006: ['Turati M et al., J Child Orthop 2026', 'CC BY-NC 4.0'],
  PMC10020308: ['Keller G et al., Radiol Med 2023', 'CC BY 4.0'],
  PMC2989003: ['Hermans JJ et al., Skeletal Radiol 2011', 'CC BY-NC 4.0'],
  PMC13326886: ['Cox HM et al., EFORT Open Rev 2026', 'CC BY 4.0'],
  PMC12088303: ['Sinha R et al., JPOSNA 2024', 'CC BY-NC 4.0'],
  PMC5883171: ['Albers CE et al., J Hip Preserv Surg 2016', 'CC BY-NC 4.0'],
  PMC13239846: ['Andronic O et al., J Exp Orthop 2026', 'CC BY 4.0'],
  PMC10946968: ['Murphy NJ et al., J Orthop Res 2023', 'CC BY 4.0'],
  PMC11355172: ['Carotti M et al., J Pers Med 2024', 'CC BY 4.0'],
  PMC13661692: ['Herregods N et al., Eur Radiol 2026', 'CC BY 4.0'],
  PMC7768406: ['Møller JM et al., BJR Open 2020', 'CC BY 4.0'],
  PMC13115461: ['Sanchez L et al., Children 2026', 'CC BY 4.0'],
  PMC13375966: ['De Oliveira N et al., Childs Nerv Syst 2026', 'CC BY 4.0'],
  PMC13601100: ['Staartjes VE et al., Acta Neurochir 2026', 'CC BY 4.0'],
  PMC12855554: ['Korhonen T et al., Eur J Radiol Open 2026', 'CC BY 4.0'],
  PMC5460517: ['Kumar Y et al., BMC Musculoskelet Disord 2017', 'CC BY 4.0'],
  PMC7160219: ['Zanchi F et al., Eur Radiol 2020', 'CC BY 4.0'],
  PMC10864152: ['Park JH et al., J Korean Soc Radiol 2024', 'CC BY-NC 4.0'],
  PMC13831306: ['Serfaty T et al., Eur J Radiol Open 2026', 'CC BY 4.0'],
  PMC8719475: ['Shahabpour M et al., J Belg Soc Radiol 2021', 'CC BY 4.0'],
  PMC13447642: ['Cerezal A et al., Insights Imaging 2026', 'CC BY 4.0'],
  PMC13652943: ['Bouredoucen H, Skeletal Radiol 2026', 'CC BY 4.0'],
  PMC10931194: ['Vogin G et al., Cancers 2024', 'CC BY 4.0'],
  PMC13418003: ['Peker A et al., Tomography 2026', 'CC BY 4.0'],
  PMC12568768: ['Lee IS et al., Korean J Radiol 2025', 'CC BY-NC 4.0'],
  PMC13198472: ['Peng L et al., Skeletal Radiol 2026', 'CC BY 4.0'],
  PMC10177815: ['Kim Y et al., Diagnostics 2023', 'CC BY 4.0'],
  PMC6682845: ['Rosskopf AB et al., Insights Imaging 2019', 'CC BY 4.0'],
};

const image = (fichier, article, caption) => {
  if (!ARTICLES[article]) throw new Error(`Article inconnu : ${article}`);
  const [credit, licence] = ARTICLES[article];
  return {
    url: `/protocols/msk/${fichier}.jpg`,
    caption,
    credit: `${credit}, image recadrée`,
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

const sequence = (name, duration, dans, reglages, justification, description = '', images = [], onlyIf = '') => ({
  name,
  duration,
  onlyIf,
  versions: dans.split('').map((c) => VERSIONS[c]),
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

const ref = (authors, title, journal, year, doi) => ({ title, authors, journal, year, url: `https://doi.org/${doi}` });

module.exports = { image, versions, sequence, ESSR, ref };
