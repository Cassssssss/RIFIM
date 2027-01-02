import { byRegion, durationText, firstVersion, recommendedVersion, formatMinutes, optionalOf, parseMinutes, reviewFirst, safeUrl, sequencesOf, totalOf, versionSummaries } from './protocolVersions';

const protocol = {
  versions: [{ id: 'rapide', name: 'Rapide' }, { id: 'ideale', name: 'Idéale' }],
  sequences: [
    { name: 'A', duration: '3min 30s', versions: ['rapide', 'ideale'] },
    { name: 'B', duration: '4 min', versions: ['ideale'] },
    { name: 'C', duration: '', versions: ['ideale'] },
  ],
};

test('lit les durées écrites de plusieurs façons', () => {
  expect(parseMinutes('3min 30s')).toBe(3.5);
  expect(parseMinutes('3 min 30')).toBe(3.5);
  expect(parseMinutes('45 s')).toBe(0.75);
  expect(parseMinutes('1h10')).toBe(70);
  expect(parseMinutes('5')).toBe(5);
  expect(parseMinutes('')).toBe(0);
  expect(parseMinutes(undefined)).toBe(0);
});

test('écrit les durées', () => {
  expect(formatMinutes(3.5)).toBe('3 min 30');
  expect(formatMinutes(4)).toBe('4 min');
  expect(formatMinutes(70)).toBe('1 h 10');
  expect(formatMinutes(0)).toBe('');
});

test('range les séquences par version et additionne leurs durées', () => {
  expect(sequencesOf(protocol, 'rapide').map((s) => s.name)).toEqual(['A']);
  expect(sequencesOf(protocol).length).toBe(3);
  expect(versionSummaries(protocol).map((v) => [v.id, v.count, v.minutes])).toEqual([['rapide', 1, 3.5], ['ideale', 3, 7.5]]);
});

test('ne compte pas une séquence facultative dans la durée de tout le monde', () => {
  const sequences = [{ duration: '3min' }, { duration: '6min', onlyIf: 'dos opéré' }, { duration: '4min', onlyIf: '' }];
  expect(totalOf(sequences)).toBe(7);
  expect(optionalOf(sequences)).toBe(6);
});

test('un ancien protocole, sans version, garde sa durée simple', () => {
  expect(durationText({ sequences: [{ duration: '3min' }, { duration: '4min' }] })).toBe('7 min');
  expect(durationText({ sequences: [] })).toBe('');
});

test('refuse les adresses dangereuses', () => {
  expect(safeUrl('https://doi.org/10.1/x')).toBe('https://doi.org/10.1/x');
  expect(safeUrl('/protocols/msk/a.jpg')).toBe('/protocols/msk/a.jpg');
  expect(safeUrl('javascript:alert(1)')).toBe('');
  expect(safeUrl('//evil.example')).toBe('');
});

test("ne dit « recommandée » que si l'auteur l'a choisie parmi plusieurs versions", () => {
  const versions = [{ id: 'a', name: 'Rapide' }, { id: 'b', name: 'Idéale', useWhen: 'La routine.' }];
  expect(recommendedVersion({ versions, defaultVersion: 'a' }).name).toBe('Rapide');
  expect(recommendedVersion({ versions })).toBeNull();
  expect(recommendedVersion({ versions, defaultVersion: 'supprimée' })).toBeNull();
  expect(recommendedVersion({ versions: versions.slice(0, 1), defaultVersion: 'a' })).toBeNull();
  expect(recommendedVersion(null)).toBeNull();
});

test("ouvre la version recommandée par l'auteur, sinon celle de routine", () => {
  const versions = [{ id: 'a', name: 'Rapide', useWhen: '' }, { id: 'b', name: 'Intermédiaire', useWhen: "L'examen de routine." }, { id: 'c', name: 'Idéale' }];
  const sequences = [{ duration: '3', versions: ['a', 'b', 'c'] }, { duration: '3', versions: ['b', 'c'] }, { duration: '3', versions: ['c'] }];
  expect(firstVersion({ versions, sequences }).id).toBe('b');
  expect(firstVersion({ versions, sequences, defaultVersion: 'c' }).id).toBe('c');
  expect(firstVersion({ versions, sequences, defaultVersion: 'supprimée' }).id).toBe('b');
});

test('sans version de routine : celle du milieu, ou la plus complète des deux', () => {
  const versions = [{ id: 'c' }, { id: 'a' }, { id: 'b' }];
  const sequences = [{ duration: '3', versions: ['a', 'b', 'c'] }, { duration: '3', versions: ['b', 'c'] }, { duration: '3', versions: ['c'] }];
  expect(firstVersion({ versions, sequences }).id).toBe('b');
  expect(firstVersion({ versions: versions.slice(0, 2), sequences }).id).toBe('c');
  expect(firstVersion({ versions: [], sequences })).toBeNull();
  expect(firstVersion(null)).toBeNull();
});

test('range les protocoles de la tête aux pieds, puis par ordre alphabétique', () => {
  const list = [['Zèbre', 'Autre'], ['Genou', 'Membre Inférieur'], ['Cheville', 'Membre Inférieur'], ['Lombaire', 'Rachis'], ['Sans région', undefined]]
    .map(([title, anatomicalRegion]) => ({ title, anatomicalRegion }));
  expect(byRegion(list).map((g) => [g.region, g.protocols.map((p) => p.title)])).toEqual([
    ['Rachis', ['Lombaire']], ['Membre inférieur', ['Cheville', 'Genou']], ['Autres', ['Sans région', 'Zèbre']],
  ]);
});

test('met en tête les protocoles à vérifier, et les range avec les autres une fois validés', () => {
  const list = [['Genou', 'Membre Inférieur', 'Brouillon'], ['Coude', 'Membre Supérieur', 'En révision'], ['Cou', 'Cervical', 'En révision']]
    .map(([title, anatomicalRegion, status]) => ({ title, anatomicalRegion, status }));
  const shape = (protocols) => reviewFirst(protocols).map((g) => [g.region, Boolean(g.review), g.protocols.map((p) => p.title)]);
  expect(shape(list)).toEqual([['À vérifier', true, ['Cou', 'Coude']], ['Membre inférieur', false, ['Genou']]]);
  expect(shape(list.map((p) => ({ ...p, status: 'Validé' })))).toEqual([['Cervical', false, ['Cou']], ['Membre supérieur', false, ['Coude']], ['Membre inférieur', false, ['Genou']]]);
});
