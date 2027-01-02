// Les protocoles fournis : chaque image montre sa séquence, chaque séquence cite son étude.
const { defauts, ecartsAuReleve } = require('../../scripts/protocoles-irm-osteo/controle');
const { releveDe } = require('../../scripts/protocoles-irm-osteo/etudes');
const { firstVersion } = require('./protocolVersions');
const protocols = require('../../scripts/protocoles-irm-osteo');

const copy = (value) => JSON.parse(JSON.stringify(value));
const lumbar = () => copy(protocols.find((p) => /lombaire/.test(p.title)));
const named = (protocol, name) => protocol.sequences.find((s) => s.name.startsWith(name));

test.each(protocols.map((p) => [p.title, p]))('%s', (title, protocol) => {
  expect(defauts(protocol)).toEqual([]);
});

test('refuse un coronal T2 présenté comme un coronal STIR', () => {
  const protocol = lumbar();
  named(protocol, 'Coronal STIR').images = [named(protocol, 'Axial T2').images[2]];
  expect(defauts(protocol)).toEqual([expect.stringContaining('lombaire-extraforaminal.jpg montre')]);
});

test('refuse le bon contraste dans le mauvais plan, et une image avec ou sans suppression de graisse à la place de l’autre', () => {
  const protocol = lumbar();
  const image = named(protocol, 'Coronal STIR').images[0];
  const check = (view) => { named(protocol, 'Coronal STIR').images = [{ ...image, views: [view] }]; return defauts(protocol).length; };
  expect(['coronal STIR', 'sagittal STIR', 'coronal T1', 'coronal T2 FS'].map(check)).toEqual([0, 1, 1, 1]);
});

test('ouvre chaque protocole sur sa version recommandée, et refuse un protocole qui n’en a pas', () => {
  protocols.forEach((p) => expect([p.title, firstVersion(p).id]).toEqual([p.title, p.defaultVersion]));
  // Le coronal STIR est conseillé à tous : il fait partie de la version qui s'ouvre.
  const protocol = lumbar();
  expect(named(protocol, 'Coronal STIR').versions).toContain(protocol.defaultVersion);
  expect(defauts({ ...protocol, defaultVersion: '' })).toContain('IRM lombaire, lomboradiculalgie : aucune version recommandée');
});

test('refuse une séquence sans étude, ou une étude absente des références', () => {
  const protocol = lumbar();
  named(protocol, 'Coronal STIR').basedOn = '';
  named(protocol, 'Sagittal T1').basedOn = 'Untel 2020.';
  expect(defauts(protocol)).toEqual([expect.stringContaining('Untel 2020 absente'), expect.stringContaining('aucune étude citée')]);
});

test('« X ou Y » accepte l’un ou l’autre, en 2D comme en 3D, et rien d’autre', () => {
  const neck = copy(protocols.find((p) => /cervicale/.test(p.title)));
  const oblique = named(neck, 'Sagittal oblique');
  const check = (view) => { oblique.images = [{ ...oblique.images[0], views: [view] }]; return defauts(neck).length; };
  expect(['sagittal oblique T2', 'sagittal oblique 3D T2', 'sagittal T2', 'sagittal oblique T1', 'axial 3D T2'].map(check)).toEqual([0, 0, 1, 1, 1]);
});

test('les dix derniers protocoles arrivent « à vérifier », et aucun n’est partagé', () => {
  expect(protocols.filter((p) => p.status === 'En révision')).toHaveLength(10);
  expect(protocols.filter((p) => p.public)).toEqual([]);
  expect(new Set(protocols.map((p) => p.title)).size).toBe(protocols.length);
});

test('une douleur qui peut venir d’à côté : le coronal STIR large est dans la version recommandée', () => {
  [/lombaire/, /cervicale/, /pubalgie/, /prothèse de hanche/].forEach((title) => {
    const protocol = protocols.find((p) => title.test(p.title));
    const wide = named(protocol, 'Coronal STIR');
    expect([protocol.title, wide.versions.includes(protocol.defaultVersion), wide.onlyIf || '']).toEqual([protocol.title, true, '']);
  });
});

describe('les études sont relevées avant de choisir le protocole', () => {
  const neck = () => copy(protocols.find((p) => /cervicale/.test(p.title)));

  test('refuse un protocole dont les études ne sont pas relevées', () => {
    expect(defauts({ ...lumbar(), title: 'IRM de la clavicule' })).toContain('IRM de la clavicule : études pas encore relevées (etudes.js)');
  });

  test('refuse l’oubli d’une séquence que les études proposent à tous', () => {
    const forgotten = neck();
    forgotten.sequences = forgotten.sequences.filter((s) => !s.name.startsWith('Coronal STIR'));
    expect(defauts(forgotten)).toContainEqual(expect.stringContaining('« Coronal STIR, grand champ » n\'est pas dans la version recommandée'));
    const late = neck();
    named(late, 'Coronal STIR').versions = ['ideale'];
    expect(defauts(late)).toContainEqual(expect.stringContaining('n\'est pas dans la version recommandée'));
    const timid = neck();
    named(timid, 'Coronal STIR').onlyIf = 'douleur de l’épaule';
    expect(defauts(timid)).toContainEqual(expect.stringContaining('proposé à tous par ESSR 2016'));
  });

  test('refuse une séquence imposée à tous sans qu’une source le propose', () => {
    const protocol = copy(protocols.find((p) => /masse des parties molles/.test(p.title)));
    delete named(protocol, 'Axial T1 dynamique').onlyIf;
    expect(defauts(protocol)).toEqual([expect.stringContaining('aucune source relevée ne la propose à tous')]);
  });

  test('refuse un écart sans raison, une source non lue, et un relevé sans causes voisines', () => {
    const protocol = neck();
    const survey = copy(releveDe(protocol.title));
    expect(ecartsAuReleve(protocol, survey)).toEqual([]);
    survey.pourTous.push({ quoi: 'axial STIR', source: 'Untel 2020' });
    survey.causesVoisines = [];
    expect(ecartsAuReleve(protocol, survey)).toEqual([
      expect.stringContaining('Untel 2020 ni lue ni en référence'),
      expect.stringContaining('absent du protocole, sans raison écrite'),
      expect.stringContaining('relevé sans « causesVoisines »'),
    ]);
  });

  test('une séquence « seulement si » se voit dès la version recommandée, et aucune version n’en répète une autre', () => {
    const hidden = neck();
    named(hidden, 'Sagittal STIR').versions = ['ideale'];
    expect(defauts(hidden)).toContainEqual(expect.stringContaining('absente de la version recommandée'));
    const twice = neck();
    twice.sequences = twice.sequences.filter((s) => s.name !== 'Axial T2*');
    expect(defauts(twice)).toContainEqual(expect.stringContaining('la version Idéale répète la précédente'));
  });
});
