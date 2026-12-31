import { afterRemoval, afterSwap, renumberKeys, withoutOption } from './renumber';

test('supprimer une réponse garde à chaque autre sa phrase, sa case et ses fiches', () => {
  const before = {
    title: 'Genou',
    crData: { crTexts: { menisque: { 0: 'Normal.', 1: 'Fissure.', 2: 'Anse de seau.' }, lca: { 0: 'Continu.' } }, freeTexts: { libre: 'x' } },
    selectedOptions: { menisque: [0, 2], lca: [0] },
    links: { 1: ['question'], '1-options-0': ['normal'], '1-options-2': ['anse'], '1-options-2-subQuestions-0': ['siège'], '0-options-2': ['autre question'] },
  };
  const after = withoutOption(before, 'menisque', [1, 'options', 0]);
  expect(after).toEqual({
    title: 'Genou',
    crData: { crTexts: { menisque: { 0: 'Fissure.', 1: 'Anse de seau.' }, lca: { 0: 'Continu.' } }, freeTexts: { libre: 'x' } },
    selectedOptions: { menisque: [1], lca: [0] },
    links: { 1: ['question'], '1-options-1': ['anse'], '1-options-1-subQuestions-0': ['siège'], '0-options-2': ['autre question'] },
  });
  expect(before.crData.crTexts.menisque[0]).toBe('Normal.'); // Ctrl+Z doit retrouver l'ancien
});

test('une question sans phrase ni case ne gagne rien', () => {
  expect(withoutOption({ crData: {}, links: {} }, 'q', [0, 'options', 1])).toEqual({ crData: {}, links: {} });
  expect(withoutOption({}, 'q', [0, 'options', 1])).toEqual({ links: {} });
});

test('déplacer une question emmène ses fiches et celles de ses réponses', () => {
  const links = { 0: ['a'], '0-options-1': ['a1'], 1: ['b'], 10: ['k'] };
  expect(renumberKeys(links, [], afterSwap(0, 1))).toEqual({ 1: ['a'], '1-options-1': ['a1'], 0: ['b'], 10: ['k'] });
});

test('supprimer une question remonte les fiches des suivantes', () => {
  const links = { 0: ['a'], 1: ['b'], '1-options-0': ['b0'], '2-options-0': ['c0'], 11: ['l'] };
  expect(renumberKeys(links, [], afterRemoval(1))).toEqual({ 0: ['a'], '1-options-0': ['c0'], 10: ['l'] });
});

test('une sous-question déplacée ne touche que ses voisines', () => {
  const links = { '0-options-1-subQuestions-0': ['x'], '0-options-1-subQuestions-1-options-0': ['y'], '0-options-11-subQuestions-0': ['z'] };
  expect(renumberKeys(links, [0, 'options', 1, 'subQuestions'], afterSwap(0, 1))).toEqual({
    '0-options-1-subQuestions-1': ['x'], '0-options-1-subQuestions-0-options-0': ['y'], '0-options-11-subQuestions-0': ['z'],
  });
});
