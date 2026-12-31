import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import MprViewer from './MprViewer';
import useMarks from '../utils/useMarks';

jest.mock('../utils/axiosConfig', () => ({ get: jest.fn() }));

// 20 colonnes × 16 lignes × 10 coupes, affichées en 200 × 160 : un pixel d'image vaut 10 pixels d'écran.
const slice = () => ({ rows: 16, columns: 20, samples: new Float32Array(320), slope: 1, intercept: 0, center: 0, width: 1, inverted: false, aspect: 1 });
const urls = Array.from({ length: 10 }, (_, i) => `https://example.test/rifim/1/c.${i}.jpg`);
const sensitivity = { scroll: 1, zoom: 1, pan: 1, contrast: 1 };
const original = { rect: HTMLCanvasElement.prototype.getBoundingClientRect, context: HTMLCanvasElement.prototype.getContext, capture: Element.prototype.setPointerCapture };
let host, root, annotations;

const label = key => host.querySelector(`[data-mpr-plane="${key}"] canvas`).getAttribute('aria-label');
const layout = () => [...host.querySelectorAll('[data-mpr-plane]')].map(el => el.dataset.mprPlane);
const handle = key => plane(key).querySelector('button[title="Glisser vers la grande vue"]');
const plane = key => host.querySelector(`[data-mpr-plane="${key}"]`);
const shown = () => ['axial', 'coronal', 'sagittal'].map(key => Number(plane(key).querySelector('canvas').getAttribute('aria-label').split(' ').pop()));
const lines = () => host.querySelectorAll('[data-mpr-plane] .mprLines line').length;
const pointer = (type, key, [clientX, clientY], options) => act(() => {
  Simulate[type](plane(key), { button: 0, pointerId: 1, clientX, clientY, ...options });
});
const drag = (key, from, to, options) => {
  pointer('pointerMove', key, from);
  pointer('pointerDown', key, from, options);
  pointer('pointerMove', key, to, { buttons: 1 });
  pointer('pointerUp', key, to);
};
const press = (key, options, target = document.body) => act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...options })); });

// Le viewer garde ces réglages ; ici, on ne lui en demande pas plus.
function Host({ acquisition = 'axial', reversed = false, ...props }) {
  const [showLines, setShowLines] = useState(true);
  annotations = useMarks('1');
  return (
    <MprViewer store={store} folder="Photos" urls={urls} startWindow={null} sensitivity={sensitivity} nativeSize
      layout={{ acquisition, reversed }} showLines={showLines} onToggleLines={() => setShowLines(!showLines)} annotations={annotations} {...props} />
  );
}
const store = { loadAll: async () => urls.map(slice) };
const render = (props) => act(async () => root.render(<Host {...props} />));

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.ImageData = function ImageData(width, height) { this.data = new Uint8ClampedArray(width * height * 4); };
  HTMLCanvasElement.prototype.getContext = () => ({ putImageData() {} });
  HTMLCanvasElement.prototype.getBoundingClientRect = function box() { return { left: 0, top: 0, width: this.width * 10, height: this.height * 10 }; };
  Element.prototype.setPointerCapture = () => {};
  global.ResizeObserver = class { observe() {} disconnect() {} };
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await render();
});
// Glisse la poignée d'une recoupe jusqu'au-dessus d'une autre vue ; le navigateur termine toujours par un clic.
const carry = (from, over) => {
  document.elementFromPoint = () => over && plane(over).querySelector('canvas');
  const grip = handle(from);
  const send = (type, clientX) => act(() => Simulate[type](grip, { button: 0, buttons: 1, pointerId: 1, clientX, clientY: 0 }));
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
  delete global.ResizeObserver;
  HTMLCanvasElement.prototype.getBoundingClientRect = original.rect;
  HTMLCanvasElement.prototype.getContext = original.context;
  Element.prototype.setPointerCapture = original.capture;
});

// Au départ : coupe 6, ligne 9 et colonne 11. Dans la grande vue, les repères sont donc à x = 105 et y = 85.
test('un clic gauche à côté des repères fait défiler le plan touché, et lui seul', () => {
  expect(shown()).toEqual([6, 9, 11]);
  drag('axial', [30, 30], [30, 46]);
  expect(shown()).toEqual([8, 9, 11]);
  drag('coronal', [30, 5], [30, 29]);
  expect(shown()).toEqual([8, 12, 11]);
  drag('sagittal', [10, 5], [10, -11]);
  expect(shown()).toEqual([8, 12, 9]);
});

test('le curseur montre le geste en cours, puis redevient normal', () => {
  const during = (options) => {
    pointer('pointerDown', 'axial', [30, 30], { buttons: 1, ...options });
    const gesture = document.documentElement.dataset.gesture;
    pointer('pointerUp', 'axial', [30, 30], options);
    expect(document.documentElement.dataset.gesture).toBeUndefined();
    return gesture;
  };
  expect(during({ button: 0 })).toBe('scroll');
  expect(during({ button: 0, shiftKey: true })).toBe('pan');
  expect(during({ button: 2 })).toBe('zoom');
  expect(during({ button: 2, shiftKey: true })).toBe('window');
});

test('un simple clic ne déplace rien', () => {
  drag('axial', [30, 30], [30, 30]);
  drag('axial', [109, 30], [109, 30]);
  expect(shown()).toEqual([6, 9, 11]);
});

test('un repère se déplace quand la souris est dessus, sans faire défiler ni bouger l\'autre', () => {
  pointer('pointerMove', 'axial', [108, 30]);
  expect(plane('axial').style.cursor).toBe('ew-resize');
  drag('axial', [108, 30], [148, 70]);
  expect(shown()).toEqual([6, 9, 15]);
  drag('axial', [30, 82], [30, 42]);
  expect(shown()).toEqual([6, 5, 15]);
  pointer('pointerMove', 'axial', [60, 120]);
  expect(plane('axial').style.cursor).toBe('');
});

test('au croisement, les deux repères se déplacent ensemble', () => {
  pointer('pointerMove', 'axial', [105, 85]);
  expect(plane('axial').style.cursor).toBe('move');
  drag('axial', [105, 85], [65, 45]);
  expect(shown()).toEqual([6, 5, 7]);
});

test('« R » cache puis remet les repères ; cachés, ils ne se saisissent plus', () => {
  expect(lines()).toBe(6);
  press('r');
  expect(lines()).toBe(0);
  drag('axial', [105, 85], [105, 101]);
  expect(shown()).toEqual([8, 9, 11]);
  press('R');
  expect(lines()).toBe(6);
  expect(shown()).toEqual([8, 9, 11]);
});

test('les raccourcis ne se déclenchent ni avec Cmd ou Ctrl, ni en restant appuyé', () => {
  ['r', 'c', 's'].forEach((letter) => {
    press(letter, { metaKey: true });
    press(letter, { ctrlKey: true });
    press(letter, { repeat: true });
  });
  expect(lines()).toBe(6);
  expect(layout()).toEqual(['axial', 'coronal', 'sagittal']);
});

test('A, C et S mettent leur plan dans la grande vue, sans changer les coupes', () => {
  press('s');
  expect(layout()).toEqual(['sagittal', 'coronal', 'axial']);
  press('C');
  expect(layout()).toEqual(['coronal', 'sagittal', 'axial']);
  press('c');
  expect(layout()).toEqual(['coronal', 'sagittal', 'axial']);
  press('a');
  expect(layout()[0]).toBe('axial');
  expect(shown()).toEqual([6, 9, 11]);
});

test('le plan demandé à l\'ouverture est respecté, et corriger le plan des images les remet en grand', async () => {
  await act(async () => root.render(null));
  await render({ startPlane: 'coronal' });
  expect(layout()[0]).toBe('coronal');
  // Des images sagittales : ce sont elles, coupe 6 sur 10, que « S » montre.
  await render({ startPlane: 'coronal', acquisition: 'sagittal' });
  expect(layout()[0]).toBe('sagittal');
  expect(plane('sagittal').textContent).toContain('Sagittal - 6/10');
  expect(plane('axial').textContent).toContain('proportions estimées');
});

test('la barre du bas a disparu', () => {
  expect(host.querySelector('input')).toBeNull();
  expect(host.textContent).not.toMatch(/Écart entre|Retourner|règle-le/);
});

test('Shift + clic gauche déplace l\'image, même sur un repère', () => {
  drag('axial', [105, 30], [125, 60], { shiftKey: true });
  expect(shown()).toEqual([6, 9, 11]);
  expect(plane('axial').firstChild.style.transform).toBe('scale(1) translate(20px, 30px)');
});

test('l\'étiquette de chaque vue suit la coupe affichée', () => {
  drag('coronal', [30, 5], [30, 29]);
  expect(plane('coronal').textContent).toContain('Coronal - 12/16');
  expect(label('coronal')).toBe('Coronal, coupe 12');
});

test('glisser une recoupe sur la grande vue les échange, sans changer les coupes', () => {
  expect(layout()).toEqual(['axial', 'coronal', 'sagittal']);
  carry('sagittal', 'axial');
  expect(layout()).toEqual(['sagittal', 'coronal', 'axial']);
  expect(shown()).toEqual([6, 9, 11]);
  expect(handle('sagittal')).toBeNull();
  // Les gestes suivent le plan, où qu'il soit affiché, et les flèches suivent la grande vue.
  drag('axial', [30, 30], [30, 46]);
  expect(shown()).toEqual([8, 9, 11]);
  press('ArrowDown');
  expect(shown()).toEqual([8, 9, 12]);
  carry('axial', 'sagittal');
  expect(layout()).toEqual(['axial', 'coronal', 'sagittal']);
});

test('lâcher une recoupe ailleurs, ou sur elle-même, ne change rien', () => {
  carry('coronal', null);
  carry('coronal', 'coronal');
  expect(layout()).toEqual(['axial', 'coronal', 'sagittal']);
  expect(shown()).toEqual([6, 9, 11]);
});

test('un simple clic sur la poignée, ou Entrée, met la recoupe dans la grande vue', () => {
  act(() => Simulate.click(handle('coronal')));
  expect(layout()).toEqual(['coronal', 'axial', 'sagittal']);
});

const transform = key => plane(key).firstChild.style.transform;
const zoom = (key) => {
  pointer('pointerDown', key, [30, 100], { button: 2 });
  pointer('pointerMove', key, [30, 20], { buttons: 2 });
};

test('un zoom relâché hors de la page s\'arrête dès que la souris revient sans bouton enfoncé', () => {
  zoom('coronal');
  const zoomed = transform('coronal');
  expect(zoomed).not.toContain('scale(1)');
  pointer('pointerMove', 'coronal', [30, 90], { buttons: 0 });
  pointer('pointerMove', 'coronal', [30, 140], { buttons: 0 });
  expect(transform('coronal')).toBe(zoomed);
});

test('une recoupe relâchée hors de la page n\'est plus en train d\'être glissée', () => {
  const grip = handle('coronal');
  const send = (type, clientX, buttons) => act(() => Simulate[type](grip, { button: 0, buttons, pointerId: 1, clientX, clientY: 0 }));
  document.elementFromPoint = () => plane('axial');
  send('pointerDown', 0, 1);
  send('pointerMove', 50, 1);
  expect(host.querySelector('.mprCarried')).not.toBeNull();
  send('pointerMove', 60, 0);
  expect(host.querySelector('.mprCarried')).toBeNull();
  send('pointerUp', 60, 0);
  delete document.elementFromPoint;
  expect(layout()).toEqual(['axial', 'coronal', 'sagittal']);
});

test('après un échange, les deux images reprennent la taille de leur nouvelle case, pas la troisième', () => {
  ['axial', 'coronal', 'sagittal'].forEach((key) => {
    zoom(key);
    pointer('pointerUp', key, [30, 20]);
  });
  const untouched = transform('coronal');
  carry('sagittal', 'axial');
  expect(transform('sagittal')).toBe('scale(1) translate(0px, 0px)');
  expect(transform('axial')).toBe('scale(1) translate(0px, 0px)');
  expect(transform('coronal')).toBe(untouched);
});

describe('double-clic sur une vue', () => {
  const visible = () => layout().filter(key => !host.querySelector('.mprSolo') || plane(key).classList.contains('mprMain'));
  const doubleClick = (key, at = [30, 30], options) => {
    [1, 2].forEach(() => {
      pointer('pointerDown', key, at, options);
      pointer('pointerUp', key, at, options);
    });
  };

  test('enchaînés sans pause, tous les double-clics comptent', () => {
    const seen = [1, 2, 3, 4].map(() => {
      doubleClick('axial');
      return visible().length;
    });
    expect(seen).toEqual([1, 3, 1, 3]);
  });

  test('elle s\'affiche seule, puis tout revient comme avant : disposition, zooms et coupes', () => {
    press('c');
    zoom('coronal');
    pointer('pointerUp', 'coronal', [30, 20]);
    zoom('sagittal');
    pointer('pointerUp', 'sagittal', [30, 20]);
    const before = { layout: layout(), zooms: layout().map(transform), slices: shown() };
    doubleClick('sagittal', [10, 5]);
    expect(visible()).toEqual(['sagittal']);
    expect(transform('sagittal')).toBe('scale(1) translate(0px, 0px)'); // elle remplit sa nouvelle case
    zoom('sagittal');
    pointer('pointerUp', 'sagittal', [30, 20]);
    doubleClick('sagittal', [10, 5]);
    expect(visible()).toHaveLength(3);
    expect({ layout: layout(), zooms: layout().map(transform), slices: shown() }).toEqual(before);
  });

  test('seule en grand, elle garde ses gestes ; A, C et S changent de plan sans toucher à la disposition d\'avant', () => {
    doubleClick('coronal', [30, 5]);
    expect(handle('coronal')).toBeNull();
    press('ArrowDown');
    drag('coronal', [30, 5], [30, 29]);
    expect(shown()).toEqual([6, 13, 11]);
    press('s');
    expect(visible()).toEqual(['sagittal']);
    press('ArrowDown');
    expect(shown()).toEqual([6, 13, 12]);
    doubleClick('sagittal', [10, 5]);
    expect(layout()).toEqual(['axial', 'coronal', 'sagittal']);
    expect(visible()).toHaveLength(3);
  });

  test('défiler par petits gestes rapides ou cliquer sur un bouton n\'agrandit rien', () => {
    drag('axial', [30, 30], [30, 38]);
    drag('axial', [30, 30], [30, 38]);
    expect(visible()).toHaveLength(3);
    [1, 2].forEach(() => ['pointerDown', 'pointerUp'].forEach((type) => (
      act(() => Simulate[type](handle('coronal'), { button: 0, pointerId: 1, clientX: 30, clientY: 30 }))
    )));
    expect(visible()).toHaveLength(3);
  });

  test('le clic qui finit une mesure ne compte pas dans un double-clic', () => {
    act(() => annotations.setTool('density'));
    act(() => Simulate.pointerDown(plane('axial').querySelector('.marks'), { button: 0, pointerId: 1, clientX: 30, clientY: 30 }));
    act(() => annotations.setTool(null));
    pointer('pointerDown', 'axial', [30, 30]);
    pointer('pointerUp', 'axial', [30, 30]);
    expect(visible()).toHaveLength(3);
    pointer('pointerDown', 'axial', [30, 30]);
    pointer('pointerUp', 'axial', [30, 30]);
    expect(visible()).toEqual(['axial']);
  });

  test('sur un repère, un léger tremblement ne le décale pas', () => {
    pointer('pointerDown', 'axial', [105, 30]);
    pointer('pointerMove', 'axial', [108, 30], { buttons: 1 });
    pointer('pointerUp', 'axial', [108, 30]);
    expect(shown()).toEqual([6, 9, 11]);
  });

  test('un double-clic sur la poignée échange les vues une seule fois', () => {
    act(() => Simulate.click(handle('coronal'), { detail: 1 }));
    act(() => Simulate.click(handle('axial'), { detail: 2 }));
    expect(layout()).toEqual(['coronal', 'axial', 'sagittal']);
  });
});
