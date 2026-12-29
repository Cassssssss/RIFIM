import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import MprViewer from './MprViewer';

jest.mock('../utils/axiosConfig', () => ({ get: jest.fn() }));

// 20 colonnes × 16 lignes × 10 coupes, affichées en 200 × 160 : un pixel d'image vaut 10 pixels d'écran.
const slice = () => ({ rows: 16, columns: 20, samples: new Float32Array(320), slope: 1, intercept: 0, center: 0, width: 1, inverted: false, aspect: 1 });
const urls = Array.from({ length: 10 }, (_, i) => `https://example.test/rifim/1/c.${i}.jpg`);
const sensitivity = { scroll: 1, zoom: 1, pan: 1, contrast: 1 };
const original = { rect: HTMLCanvasElement.prototype.getBoundingClientRect, context: HTMLCanvasElement.prototype.getContext, capture: Element.prototype.setPointerCapture };
let host, root;

const label = key => host.querySelector(`[data-mpr-plane="${key}"] canvas`).getAttribute('aria-label');
const layout = () => [...host.querySelectorAll('[data-mpr-plane]')].map(el => el.dataset.mprPlane);
const handle = key => plane(key).querySelector('button[title="Glisse vers la grande vue"]');
const plane = key => host.querySelector(`[data-mpr-plane="${key}"]`);
const shown = () => ['origin', 'horizontal', 'vertical'].map(key => Number(plane(key).querySelector('canvas').getAttribute('aria-label').split(' ').pop()));
const lines = () => host.querySelectorAll('[data-mpr-plane] svg line').length;
const pointer = (type, key, [clientX, clientY], options) => act(() => {
  Simulate[type](plane(key), { button: 0, pointerId: 1, clientX, clientY, ...options });
});
const drag = (key, from, to, options) => {
  pointer('pointerMove', key, from);
  pointer('pointerDown', key, from, options);
  pointer('pointerMove', key, to);
  pointer('pointerUp', key, to);
};
const press = (key, options, target = document.body) => act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...options })); });

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.ImageData = function ImageData(width, height) { this.data = new Uint8ClampedArray(width * height * 4); };
  HTMLCanvasElement.prototype.getContext = () => ({ putImageData() {} });
  HTMLCanvasElement.prototype.getBoundingClientRect = function box() { return { left: 0, top: 0, width: this.width * 10, height: this.height * 10 }; };
  Element.prototype.setPointerCapture = () => {};
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  const store = { loadAll: async () => urls.map(slice) };
  await act(async () => root.render(<MprViewer store={store} caseId="1" folder="Photos" urls={urls} startWindow={null} sensitivity={sensitivity} nativeSize />));
});
// Glisse la poignée d'une recoupe jusqu'au-dessus d'une autre vue ; le navigateur termine toujours par un clic.
const carry = (from, over) => {
  document.elementFromPoint = () => over && plane(over).querySelector('canvas');
  const grip = handle(from);
  const send = (type, clientX) => act(() => Simulate[type](grip, { button: 0, pointerId: 1, clientX, clientY: 0 }));
  send('pointerDown', 0);
  send('pointerMove', 50);
  send('pointerUp', 50);
  if (grip.isConnected) act(() => Simulate.click(grip));
  delete document.elementFromPoint;
};

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete global.ImageData;
  HTMLCanvasElement.prototype.getBoundingClientRect = original.rect;
  HTMLCanvasElement.prototype.getContext = original.context;
  Element.prototype.setPointerCapture = original.capture;
});

// Au départ : coupe 6, ligne 9 et colonne 11. Dans la grande vue, les repères sont donc à x = 105 et y = 85.
test('un clic gauche à côté des repères fait défiler le plan touché, et lui seul', () => {
  expect(shown()).toEqual([6, 9, 11]);
  drag('origin', [30, 30], [30, 46]);
  expect(shown()).toEqual([8, 9, 11]);
  drag('horizontal', [30, 5], [30, 29]);
  expect(shown()).toEqual([8, 12, 11]);
  drag('vertical', [10, 5], [10, -11]);
  expect(shown()).toEqual([8, 12, 9]);
});

test('un simple clic ne déplace rien', () => {
  drag('origin', [30, 30], [30, 30]);
  drag('origin', [109, 30], [109, 30]);
  expect(shown()).toEqual([6, 9, 11]);
});

test('un repère se déplace quand la souris est dessus, sans faire défiler ni bouger l\'autre', () => {
  pointer('pointerMove', 'origin', [108, 30]);
  expect(plane('origin').style.cursor).toBe('ew-resize');
  drag('origin', [108, 30], [148, 70]);
  expect(shown()).toEqual([6, 9, 15]);
  drag('origin', [30, 82], [30, 42]);
  expect(shown()).toEqual([6, 5, 15]);
  pointer('pointerMove', 'origin', [60, 120]);
  expect(plane('origin').style.cursor).toBe('');
});

test('au croisement, les deux repères se déplacent ensemble', () => {
  pointer('pointerMove', 'origin', [105, 85]);
  expect(plane('origin').style.cursor).toBe('move');
  drag('origin', [105, 85], [65, 45]);
  expect(shown()).toEqual([6, 5, 7]);
});

test('« R » cache puis remet les repères ; cachés, ils ne se saisissent plus', () => {
  expect(lines()).toBe(6);
  press('r');
  expect(lines()).toBe(0);
  drag('origin', [105, 85], [105, 101]);
  expect(shown()).toEqual([8, 9, 11]);
  press('R');
  expect(lines()).toBe(6);
  expect(shown()).toEqual([8, 9, 11]);
});

test('« R » marche après le curseur d\'écart, mais pas en rechargeant la page ni en restant appuyé', () => {
  press('r', { metaKey: true });
  press('r', { ctrlKey: true });
  press('r', { repeat: true });
  expect(lines()).toBe(6);
  press('r', {}, host.querySelector('input[type="range"]'));
  expect(lines()).toBe(0);
});

test('Shift + clic gauche déplace l\'image, même sur un repère', () => {
  drag('origin', [105, 30], [125, 60], { shiftKey: true });
  expect(shown()).toEqual([6, 9, 11]);
  expect(plane('origin').firstChild.style.transform).toBe('scale(1) translate(20px, 30px)');
});

test('l\'étiquette de chaque vue suit la coupe affichée', () => {
  drag('horizontal', [30, 5], [30, 29]);
  expect(plane('horizontal').textContent).toContain('Recoupe horizontale - 12/16');
  expect(label('horizontal')).toBe('Recoupe horizontale, coupe 12');
});

test('glisser une recoupe sur la grande vue les échange, sans changer les coupes', () => {
  expect(layout()).toEqual(['origin', 'horizontal', 'vertical']);
  carry('vertical', 'origin');
  expect(layout()).toEqual(['vertical', 'horizontal', 'origin']);
  expect(shown()).toEqual([6, 9, 11]);
  expect(handle('vertical')).toBeNull();
  // Les gestes suivent le plan, où qu'il soit affiché, et les flèches suivent la grande vue.
  drag('origin', [30, 30], [30, 46]);
  expect(shown()).toEqual([8, 9, 11]);
  press('ArrowDown');
  expect(shown()).toEqual([8, 9, 12]);
  carry('origin', 'vertical');
  expect(layout()).toEqual(['origin', 'horizontal', 'vertical']);
});

test('lâcher une recoupe ailleurs, ou sur elle-même, ne change rien', () => {
  carry('horizontal', null);
  carry('horizontal', 'horizontal');
  expect(layout()).toEqual(['origin', 'horizontal', 'vertical']);
  expect(shown()).toEqual([6, 9, 11]);
});

test('un simple clic sur la poignée, ou Entrée, met la recoupe dans la grande vue', () => {
  act(() => Simulate.click(handle('horizontal')));
  expect(layout()).toEqual(['horizontal', 'origin', 'vertical']);
});
