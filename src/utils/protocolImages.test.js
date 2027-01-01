// Les dix protocoles fournis : chaque image montre sa séquence, chaque séquence cite son étude.
const { defauts } = require('../../scripts/protocoles-irm-osteo/controle');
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
