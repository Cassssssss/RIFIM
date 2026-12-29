import React, { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import MarksLayer from './MarksLayer';
import useMarks from '../utils/useMarks';

// Image de 200 × 100 pixels affichée à cette taille dans sa vue : un pixel d'écran vaut un pixel d'image.
const SIZE = { offsetLeft: 0, offsetTop: 0, offsetWidth: 200, offsetHeight: 100, clientWidth: 200, clientHeight: 100 };
const saved = {};
const same = point => point;
let host, root, annotations, props;

function Host() {
  const imageRef = useRef(null);
  annotations = useMarks('1');
  const { index = 0, view = { scale: 1, x: 0, y: 0 }, canCalibrate = true } = props;
  return (
    <div>
      <canvas ref={imageRef} />
      <MarksLayer elementRef={imageRef} image={{ width: 200, height: 100, kind: 'gray', mm: annotations.scales.Photos }} view={view}
        slice={{ folder: 'Photos', fixed: 2, index }} marks={annotations.marks.filter(mark => mark.index === index)}
        toImage={same} fromImage={same} annotations={annotations} canCalibrate={canCalibrate} />
    </div>
  );
}
const render = (next = {}) => { props = next; act(() => root.render(<Host />)); };
const layer = () => host.querySelector('.marks');
const labels = () => [...host.querySelectorAll('.markLabel')].map(el => el.textContent.replace(/\s/g, ' '));
const send = (type, [clientX, clientY], options, target = layer()) => act(() => Simulate[type](target, { button: 0, buttons: 1, pointerId: 1, clientX, clientY, ...options }));
const drag = (from, to, target) => { send('pointerDown', from, {}, target); send('pointerMove', to); send('pointerUp', to); };
const click = at => { send('pointerMove', at, { buttons: 0 }); send('pointerDown', at); send('pointerUp', at); };
const pick = tool => act(() => annotations.setTool(tool));
const native = (type, options, target = document.body) => act(() => { target.dispatchEvent(new MouseEvent(type, { bubbles: true, ...options })); });
const leave = () => native('pointermove', { clientX: 1000, clientY: 1000 }); // la souris s'éloigne du dernier point posé
const escape = () => act(() => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
const points = i => annotations.marks[i].points.map(([u, v]) => [Math.round(u * 200), Math.round(v * 100)]);
const write = (text) => {
  const input = host.querySelector('input');
  input.value = text;
  act(() => Simulate.blur(input));
};

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.ResizeObserver = class { observe() {} disconnect() {} };
  Object.entries(SIZE).forEach(([key, value]) => {
    saved[key] = Object.getOwnPropertyDescriptor(HTMLElement.prototype, key) || Object.getOwnPropertyDescriptor(Element.prototype, key);
    Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => value });
  });
  Element.prototype.setPointerCapture = () => {};
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  render();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Object.keys(SIZE).forEach((key) => {
    delete HTMLElement.prototype[key];
    if (key in HTMLElement.prototype || !saved[key]) return;
    Object.defineProperty(HTMLElement.prototype, key, saved[key]);
  });
  delete Element.prototype.setPointerCapture;
  delete global.ResizeObserver;
});

test('une règle se trace en glissant ou en deux clics, et suit le zoom sans changer de valeur', () => {
  pick('distance');
  drag([20, 20], [80, 20]);
  pick('distance');
  click([20, 60]);
  click([120, 60]);
  expect(points(0)).toEqual([[20, 20], [80, 20]]);
  expect(labels()).toEqual(['60 px', '100 px']);
  render({ view: { scale: 2, x: 10, y: 0 } });
  expect(labels()).toEqual(['60 px', '100 px']);
  pick('distance');
  drag([20, 30], [100, 30]); // zoom ×2 : 80 pixels d'écran font 40 pixels d'image
  expect(labels()[2]).toBe('40 px');
});

test('un simple clic sans suite, ou Échap, ne laisse rien ; un second Échap range l\'outil', () => {
  pick('distance');
  click([20, 20]);
  escape();
  expect(annotations.marks).toEqual([]);
  expect(annotations.tool).toBe('distance');
  escape();
  expect(annotations.tool).toBeNull();
});

test('changer de coupe abandonne le tracé, et chaque mesure reste sur sa coupe', () => {
  pick('distance');
  drag([20, 20], [80, 20]);
  pick('distance');
  click([20, 60]);
  render({ index: 1 });
  expect(labels()).toEqual([]);
  send('pointerMove', [90, 60], { buttons: 0 });
  expect(annotations.marks).toHaveLength(1);
  render({ index: 0 });
  expect(labels()).toEqual(['60 px']);
});

test('un clic relâché hors de la page termine le geste', () => {
  pick('distance');
  send('pointerDown', [20, 20]);
  send('pointerMove', [60, 20]);
  send('pointerMove', [90, 20], { buttons: 0 });
  send('pointerMove', [150, 80], { buttons: 0 });
  expect(points(0)).toEqual([[20, 20], [90, 20]]);
  leave();
  send('pointerDown', [90, 20], {}, host.querySelector('[data-point="1"]'));
  send('pointerMove', [100, 20]);
  send('pointerMove', [100, 20], { buttons: 0 });
  send('pointerMove', [180, 90], { buttons: 0 });
  expect(points(0)).toEqual([[20, 20], [100, 20]]);
});

test('une mesure se corrige par un point, se déplace en entier sans sortir de l\'image, et s\'efface', () => {
  pick('distance');
  drag([20, 20], [80, 20]);
  leave();
  drag([80, 20], [120, 20], host.querySelector('[data-point="1"]'));
  expect(points(0)).toEqual([[20, 20], [120, 20]]);
  drag([50, 20], [190, 50], host.querySelector('[data-point="all"]'));
  expect(points(0)).toEqual([[100, 50], [200, 50]]);
  act(() => Simulate.click(host.querySelector('button[title="Effacer"]')));
  expect(annotations.marks).toEqual([]);
});

test('clic droit, Shift + clic et clic sans outil traversent la couche', () => {
  const reached = jest.fn();
  host.addEventListener('pointerdown', reached);
  const press = (options) => act(() => { layer().dispatchEvent(Object.assign(new MouseEvent('pointerdown', { bubbles: true, ...options }), { pointerId: 1 })); });
  press({ button: 0 });
  pick('distance');
  press({ button: 2 });
  press({ button: 0, shiftKey: true });
  expect(annotations.marks).toEqual([]);
  expect(host.querySelectorAll('.markLine *')).toHaveLength(0);
  expect(reached).toHaveBeenCalledTimes(3);
});

test('angle en trois points, Cobb en deux lignes', () => {
  pick('angle');
  drag([20, 20], [20, 60]);
  click([80, 60]);
  pick('cobb');
  drag([100, 20], [150, 20]);
  drag([100, 90], [150, 40]);
  expect(labels()).toEqual(['90,0°', '45,0°']);
});

test('une flèche demande un texte facultatif, que l\'on peut corriger', () => {
  pick('arrow');
  drag([20, 20], [80, 20]);
  write('  LCA ');
  expect(labels()).toEqual(['LCA']);
  act(() => Simulate.click(host.querySelector('button[title="Modifier le texte"]')));
  write('LCP');
  expect(labels()).toEqual(['LCP']);
  pick('arrow');
  drag([20, 60], [80, 60]);
  write('');
  expect(labels()).toEqual(['LCP', '']);
});

test('l\'étalonnage donne des millimètres à toute la séquence, et un texte invalide ne change rien', () => {
  pick('distance');
  drag([20, 20], [80, 20]);
  pick('calibrate');
  drag([20, 60], [120, 60]);
  write('abc');
  expect(labels()).toEqual(['60 px']);
  pick('calibrate');
  drag([20, 60], [120, 60]);
  write('42,5');
  expect(annotations.tool).toBeNull();
  expect(labels()).toEqual(['25,5 mm']);
  expect(JSON.parse(localStorage.getItem('rifim.viewer.scale.v1:1'))).toEqual({ Photos: 0.425 });
});

test('l\'échelle ne se règle pas sur une recoupe ou un DICOM', () => {
  render({ canCalibrate: false });
  pick('calibrate');
  drag([20, 60], [120, 60]);
  expect(host.querySelector('input')).toBeNull();
  expect(layer().style.cursor).toBe('not-allowed');
});

test('un outil ne sert qu\'une fois, puis le clic gauche retrouve son rôle', () => {
  const once = {
    distance: () => drag([20, 20], [80, 20]),
    angle: () => { drag([20, 20], [20, 60]); click([80, 60]); },
    cobb: () => { drag([20, 20], [80, 20]); drag([20, 60], [80, 90]); },
    area: () => drag([20, 20], [80, 80]),
    density: () => click([50, 50]),
    arrow: () => drag([20, 20], [80, 20]),
    calibrate: () => drag([20, 20], [80, 20])
  };
  Object.entries(once).forEach(([tool, draw]) => {
    pick(tool);
    draw();
    expect([tool, annotations.tool]).toEqual([tool, null]);
    expect(layer().classList.contains('marksActive')).toBe(false);
  });
  expect(annotations.marks.map(({ tool }) => tool)).toEqual(['distance', 'angle', 'cobb', 'area', 'density', 'arrow']);
});

test('juste après le tracé, le point sous la souris ne se saisit pas : on peut défiler tout de suite', () => {
  const grips = () => host.querySelectorAll('[data-mark]').length;
  pick('distance');
  drag([20, 20], [80, 20]);
  expect(grips()).toBe(0);
  native('pointermove', { clientX: 80, clientY: 90, buttons: 1 }); // défilement en cours, bouton enfoncé
  native('pointermove', { clientX: 84, clientY: 22 });
  expect(grips()).toBe(0);
  leave();
  expect(grips()).toBe(3);
  pick('distance');
  expect(grips()).toBe(0); // un outil choisi trace, même en partant d'une mesure déjà posée
});

test('le texte d\'une flèche est gardé si l\'on clique ou défile sans appuyer sur Entrée, pas si l\'on zoome', () => {
  const typed = (text) => {
    pick('arrow');
    drag([20, 20], [80, 20]);
    host.querySelector('input').value = text;
  };
  typed('LCA');
  native('pointerdown', { button: 2 });
  native('wheel', { ctrlKey: true });
  expect(host.querySelector('input')).not.toBeNull();
  native('pointerdown', { button: 0 });
  expect(host.querySelector('input')).toBeNull();
  typed('LCP');
  native('wheel');
  expect(labels()).toEqual(['LCA', 'LCP']);
});
