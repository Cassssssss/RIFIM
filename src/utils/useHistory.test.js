import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import useHistory, { changedPath, historyReducer, startHistory } from './useHistory';

const set = (state, update, at, group) => historyReducer(state, { type: 'set', update, at, group });
const undo = (state) => historyReducer(state, { type: 'undo' });
const redo = (state) => historyReducer(state, { type: 'redo' });

test('annule et rétablit chaque action dans l’ordre', () => {
  let s = set(set(startHistory('a'), 'b', 1), 'c', 2);
  s = undo(s); expect(s.present).toBe('b');
  s = undo(s); expect(s.present).toBe('a');
  expect(undo(s)).toBe(s);
  s = redo(redo(s)); expect(s.present).toBe('c');
  expect(redo(s)).toBe(s);
});

test('une nouvelle action efface ce qui pouvait être rétabli', () => {
  const s = set(undo(set(startHistory('a'), 'b', 1)), 'z', 2);
  expect(s.future).toEqual([]);
  expect(undo(s).present).toBe('a');
});

test('une frappe continue ne fait qu’une action, une pause ou un autre champ en ouvre une', () => {
  let s = startHistory('');
  s = set(s, 'g', 1000, 'titre'); s = set(s, 'ge', 1200, 'titre'); s = set(s, 'gen', 1400, 'titre');
  expect(s.past).toEqual(['']);
  s = set(s, 'geno', 3000, 'titre');
  s = set(s, 'geno!', 3100, 'autre');
  expect(s.past).toEqual(['', 'gen', 'geno']);
});

test('une très longue frappe est coupée, et l’historique est borné', () => {
  let s = startHistory(0);
  for (let i = 1; i <= 100; i += 1) s = set(s, i, i * 100, 'texte');
  expect(s.past.length).toBeGreaterThan(1);
  for (let i = 0; i < 300; i += 1) s = set(s, `x${i}`, 1e6 + i);
  expect(s.past).toHaveLength(100);
});

test('le chargement vide l’historique', () => {
  const s = historyReducer(set(startHistory('a'), 'b', 1), { type: 'reset', update: 'chargé' });
  expect(undo(s).present).toBe('chargé');
});

test('Cmd+Z, Ctrl+Z, Maj et Ctrl+Y, sauf quand c’est désactivé', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  let history;
  const Form = ({ enabled }) => { history = useHistory('a', { enabled }); return null; };
  const root = createRoot(document.createElement('div'));
  const render = (enabled) => act(() => { root.render(<Form enabled={enabled} />); });
  const press = (key, options) => {
    const event = new KeyboardEvent('keydown', { key, cancelable: true, ...options });
    act(() => { window.dispatchEvent(event); });
    return event.defaultPrevented;
  };
  render(true);
  act(() => history.set('b'));
  act(() => history.set('c'));
  expect(press('z', { metaKey: true })).toBe(true);
  expect(history.value).toBe('b');
  press('z', { ctrlKey: true });
  expect(history.value).toBe('a');
  press('Z', { metaKey: true, shiftKey: true });
  press('y', { ctrlKey: true });
  expect(history.value).toBe('c');
  expect(press('z')).toBe(false);
  expect(history.value).toBe('c');
  render(false);
  expect(press('z', { metaKey: true })).toBe(false);
  expect(history.value).toBe('c');
  act(() => root.unmount());
});

test('retrouve la question ou l’option modifiée', () => {
  const q = (text, options = []) => ({ text, options });
  const a = [q('1'), q('2', [{ text: 'x', subQuestions: [] }, { text: 'y', subQuestions: [] }]), q('3')];
  const copy = () => JSON.parse(JSON.stringify(a));
  expect(changedPath(a, copy())).toEqual([]);
  expect(changedPath([a[0], a[2]], a)).toEqual([1]);
  expect(changedPath([...a, q('4')], a)).toEqual([2]);
  const b = copy(); b[1].options[1].text = 'z';
  expect(changedPath(b, a)).toEqual([1, 'options', 1]);
  const c = copy(); c[1].options.splice(0, 1);
  expect(changedPath(c, a)).toEqual([1, 'options', 0]);
  const d = copy(); d[1].options[0].subQuestions = [q('s')];
  expect(changedPath(a, d)).toEqual([1, 'options', 0, 'subQuestions', 0]);
});
