import { linkCitations } from './citations';

const references = [
  { authors: 'European Society of Musculoskeletal Radiology', journal: 'ESSR', year: 2016, url: 'essr' },
  { authors: 'Del Grande F et al.', journal: 'Radiology', year: 2021, url: 'grande' },
  { authors: 'Noebauer-Huhmann IM et al.', journal: 'Eur Radiol', year: 2024, url: 'masse' },
  { authors: 'Hermans JJ et al.', year: 2011 },
];

test('relie chaque étude citée à sa référence', () => {
  expect(linkCitations('ESSR 2016, réduit. Del Grande 2021 en garde cinq.', references)).toEqual([
    { text: 'ESSR 2016', url: 'essr' }, { text: ', réduit. ' }, { text: 'Del Grande 2021', url: 'grande' }, { text: ' en garde cinq.' },
  ]);
  expect(linkCitations('Noebauer-Huhmann 2024', references)).toEqual([{ text: 'Noebauer-Huhmann 2024', url: 'masse' }]);
});

test('laisse le texte tel quel sans référence ou sans lien', () => {
  expect(linkCitations('Hermans 2011 et Untel 2020', references)).toEqual([{ text: 'Hermans 2011 et Untel 2020' }]);
  expect(linkCitations('ESSR 2016', undefined)).toEqual([{ text: 'ESSR 2016' }]);
  expect(linkCitations('', references)).toEqual([]);
});

test('chaque version et chaque séquence des protocoles fournis cite une étude présente dans ses références', () => {
  // eslint-disable-next-line global-require
  const protocols = require('../../scripts/protocoles-irm-osteo');
  protocols.forEach((protocol) => [...protocol.versions, ...protocol.sequences].forEach((item) => {
    const parts = linkCitations(item.basedOn, protocol.references);
    const cited = item.basedOn.match(/\p{Lu}[\p{L}-]+ (?:19|20)\d\d/gu) || [];
    expect(cited.length).toBeGreaterThan(0);
    expect([protocol.title, item.name, parts.filter((p) => p.url).length]).toEqual([protocol.title, item.name, cited.length]);
    expect(parts.map((p) => p.text).join('')).toBe(item.basedOn);
  }));
});
