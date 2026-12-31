import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import RadiologyViewer from './RadiologyViewer';
import axios from '../utils/axiosConfig';
import { readSensitivity, SENSITIVITY_STORAGE_KEY } from '../utils/viewerSensitivity';

jest.mock('../utils/axiosConfig', () => ({ get: jest.fn() }));
const images = Array.from({ length: 100 }, (_, index) => `https://example.test/slice-${index}.png`);
let host, root, mobile, fullscreenElement;
const button = text => [...host.querySelectorAll('button')].find(el => el.textContent.trim() === text);
const viewer = (side = 'single') => host.querySelector(`[data-viewer-side="${side}"]`);
const position = (side = 'single') => viewer(side).firstChild.textContent;
const click = element => act(() => Simulate.click(element));
const wheel = (deltaY, side = 'single') => act(() => viewer(side).dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })));
const key = (target, value) => act(() => target.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true })));
const change = (label, value) => act(() => Simulate.change(host.querySelector(`input[aria-label="${label}"]`), { target: { value } }));
async function mount() {
  await act(async () => root.render(
    <MemoryRouter initialEntries={['/radiology-viewer/test']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes><Route path="/radiology-viewer/:caseId" element={<RadiologyViewer />} /></Routes>
    </MemoryRouter>
  ));
}

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.ResizeObserver = class { observe() {} disconnect() {} }; // absent de jsdom
  localStorage.clear();
  mobile = false;
  fullscreenElement = null;
  delete window.ontouchstart;
  Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
  window.matchMedia = jest.fn(query => ({ matches: query.includes('coarse') ? mobile : !mobile, addEventListener: jest.fn(), removeEventListener: jest.fn() }));
  Object.defineProperty(document, 'fullscreenElement', { get: () => fullscreenElement, configurable: true });
  HTMLElement.prototype.requestFullscreen = jest.fn(function () {
    fullscreenElement = this;
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  });
  document.exitFullscreen = jest.fn(() => {
    fullscreenElement = null;
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  });
  axios.get.mockResolvedValue({ data: { folders: ['Test'], images: { Test: images }, folderMainImages: { Test: images[0] } } });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete HTMLElement.prototype.requestFullscreen;
});

test('initial image loads; slower scrolling preserves small movements and faster scrolling advances more slices', async () => {
  await mount();
  expect(viewer().querySelector('img').src).toBe(images[0]);
  click(button('Sensibilité'));
  change('Défilement des coupes', '0.25');
  for (let i = 0; i < 3; i++) wheel(40);
  expect(position()).toBe('Test - 1/100');
  wheel(40);
  expect(position()).toBe('Test - 2/100');
  change('Défilement des coupes', '3');
  wheel(40);
  expect(position()).toBe('Test - 5/100');
  wheel(-4000);
  expect(position()).toBe('Test - 1/100');
  wheel(4000);
  expect(position()).toBe('Test - 100/100');
});

test('keyboard navigation remains one slice and does not intercept slider keys', async () => {
  await mount();
  click(button('Sensibilité'));
  change('Défilement des coupes', '3');
  key(document.body, 'ArrowDown');
  expect(position()).toBe('Test - 2/100');
  const slider = host.querySelector('input');
  key(slider, 'ArrowDown');
  key(slider, '2');
  expect(position()).toBe('Test - 2/100');
  expect(viewer('left')).toBeNull();
  key(slider, 'Escape');
  expect(host.querySelector('input')).toBeNull();
  expect(document.activeElement).toBe(button('Sensibilité'));
});

test('multiple viewers keep independent scroll remainders', async () => {
  await mount();
  click(button('1 vue'));
  wheel(20, 'left');
  wheel(20, 'right');
  expect(position('left')).toBe('Test - 1/100');
  expect(position('right')).toBe('Test - 1/100');
  wheel(20, 'left');
  expect(position('left')).toBe('Test - 2/100');
  expect(position('right')).toBe('Test - 1/100');
});

test('settings persist, reset and tolerate invalid storage', async () => {
  localStorage.setItem(SENSITIVITY_STORAGE_KEY, '{invalid');
  await mount();
  click(button('Sensibilité'));
  change('Zoom', '2');
  expect(readSensitivity().zoom).toBe(2);
  click(button('Rétablir les valeurs par défaut'));
  expect(readSensitivity()).toEqual({ scroll: 1, zoom: 1, pan: 1, contrast: 1 });
});

test('fullscreen targets the whole viewer, follows Escape and reports browser rejection', async () => {
  await mount();
  await act(async () => Simulate.click(button('Plein écran')));
  expect(fullscreenElement.contains(viewer())).toBe(true);
  expect(fullscreenElement.contains(button('Sensibilité'))).toBe(true);
  expect(button('Quitter le plein écran')).toBeTruthy();
  await act(async () => Simulate.click(button('Quitter le plein écran')));
  expect(fullscreenElement).toBeNull();
  await act(async () => Simulate.click(button('Plein écran')));
  act(() => { fullscreenElement = null; document.dispatchEvent(new Event('fullscreenchange')); });
  expect(button('Plein écran')).toBeTruthy();
  HTMLElement.prototype.requestFullscreen.mockRejectedValueOnce(new Error('Denied'));
  await act(async () => Simulate.click(button('Plein écran')));
  expect(host.querySelector('[role="alert"]').textContent).toContain('indisponible');
});

test('mobile sensitivity controls affect one-finger scrolling and pinch zoom; fullscreen stays hidden', async () => {
  mobile = true;
  Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  await mount();
  expect(button('Plein écran')).toBeUndefined();
  click(button('Sensibilité'));
  expect(host.querySelectorAll('input')).toHaveLength(3);
  change('Défilement des coupes', '2');
  change('Zoom', '2');
  const touches = y => [{ clientX: 100, clientY: y }];
  act(() => Simulate.touchStart(viewer(), { touches: touches(100) }));
  act(() => Simulate.touchMove(viewer(), { touches: touches(108) }));
  expect(position()).toBe('Test - 3/100');
  act(() => Simulate.touchEnd(viewer(), { touches: [], changedTouches: touches(108) }));
  const pinch = distance => [{ clientX: 0, clientY: 0 }, { clientX: distance, clientY: 0 }];
  act(() => Simulate.touchStart(viewer(), { touches: pinch(100) }));
  act(() => Simulate.touchMove(viewer(), { touches: pinch(150) }));
  expect(viewer().querySelector('img').style.transform).toContain('scale(2.25)');
});

test('mouse zoom, pan and contrast use their own sensitivity on a touchscreen computer', async () => {
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  await mount();
  expect(button('Plein écran')).toBeTruthy();
  click(button('Sensibilité'));
  change('Zoom', '2');
  change('Déplacement', '0.5');
  change('Contraste et luminosité', '0.25');
  const drag = (button, shiftKey, x, y) => {
    act(() => Simulate.mouseDown(viewer(), { button, shiftKey, clientX: 100, clientY: 100 }));
    act(() => Simulate.mouseMove(viewer(), { buttons: 1, clientX: 100 + x, clientY: 100 + y }));
    act(() => Simulate.mouseUp(viewer()));
  };
  drag(0, true, 20, 10);
  expect(viewer().querySelector('img').style.transform).toContain('translate(10px, 5px)');
  drag(2, true, 20, -10);
  expect(viewer().querySelector('img').style.filter).toBe('contrast(110%) brightness(105%)');
  drag(2, false, 0, -100);
  expect(viewer().querySelector('img').style.transform).toContain(`scale(${Math.exp(0.2)})`);
});

test('un double-clic met une vue en grand, le suivant rend la disposition d\'avant', async () => {
  await mount();
  key(document.body, '4');
  const press = (side, dx = 0) => {
    act(() => Simulate.pointerDown(viewer(side), { button: 0, clientX: 100, clientY: 100 }));
    act(() => Simulate.pointerMove(viewer(side), { buttons: 1, clientX: 100 + dx, clientY: 100 }));
    act(() => Simulate.pointerUp(viewer(side), { button: 0, clientX: 100 + dx, clientY: 100 }));
  };
  const doubleClick = (side, dx) => { press(side, dx); press(side, dx); };
  const large = () => host.querySelector('.enlarged')?.dataset.viewerSide;
  const zoom = (side) => viewer(side).querySelector('img').style.transform;
  const wheelZoom = (side) => act(() => viewer(side).dispatchEvent(new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true })));

  wheelZoom('bottomRight');
  const before = zoom('bottomRight');
  doubleClick('bottomRight', 30); // deux glissements rapides
  expect(large()).toBeUndefined();
  press('topLeft');
  press('bottomRight'); // deux clics, mais sur deux vues
  expect(large()).toBeUndefined();
  press('bottomRight');
  expect(large()).toBe('bottomRight');
  expect(host.querySelectorAll('.behind')).toHaveLength(3);
  expect(zoom('bottomRight')).toContain('scale(1)');
  wheelZoom('bottomRight');
  wheelZoom('bottomRight');
  key(document.body, 'ArrowDown');
  expect(position('topLeft')).toBe('Test - 1/100'); // seule la vue affichée défile
  expect(position('bottomRight')).toBe('Test - 2/100');
  doubleClick('bottomRight');
  expect(large()).toBeUndefined();
  expect(host.querySelectorAll('[data-viewer-side]')).toHaveLength(4);
  expect(zoom('bottomRight')).toBe(before);

  // Le bouton du bas ramène lui aussi à la disposition d'avant.
  doubleClick('topLeft');
  click(button('4 vues'));
  expect(large()).toBeUndefined();
  expect(host.querySelectorAll('[data-viewer-side]')).toHaveLength(4);
  // Enchaînés sans pause, tous les double-clics comptent.
  expect([1, 2, 3, 4].map(() => { doubleClick('topLeft'); return large(); })).toEqual(['topLeft', undefined, 'topLeft', undefined]);
  key(document.body, '1');
  doubleClick('single');
  expect(large()).toBeUndefined();
});

test('le curseur suit le geste : main, loupe, contraste, coupes', async () => {
  await mount();
  const { dataset } = document.documentElement;
  const during = (button, shiftKey) => {
    act(() => Simulate.mouseDown(viewer(), { button, shiftKey, clientX: 100, clientY: 100 }));
    const { gesture } = dataset;
    act(() => Simulate.mouseUp(viewer()));
    expect(dataset.gesture).toBeUndefined();
    return gesture;
  };
  expect([during(0, false), during(0, true), during(2, false), during(2, true)]).toEqual(['scroll', 'pan', 'zoom', 'window']);
  // Shift seul : la main s'ouvre avant le clic.
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', shiftKey: true, bubbles: true }));
  expect('panReady' in dataset).toBe(true);
  document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', bubbles: true }));
  expect('panReady' in dataset).toBe(false);
});

test('windowing and zoom are still applied after switching view modes', async () => {
  await mount();
  act(() => Simulate.mouseDown(viewer(), { button: 2, shiftKey: true, clientX: 100, clientY: 100 }));
  act(() => Simulate.mouseMove(viewer(), { buttons: 1, clientX: 120, clientY: 90 }));
  act(() => Simulate.mouseUp(viewer()));
  expect(viewer().querySelector('img').style.filter).toBe('contrast(140%) brightness(120%)');
  key(document.body, '4');
  expect(viewer()).toBeNull();
  key(document.body, '1');
  expect(viewer().querySelector('img').style.filter).toBe('contrast(140%) brightness(120%)');
});

test('a changed contrast is shown, follows the series and can be reset without losing zoom', async () => {
  await mount();
  const drag = (shiftKey, x, y) => {
    act(() => Simulate.mouseDown(viewer(), { button: 2, shiftKey, clientX: 100, clientY: 100 }));
    act(() => Simulate.mouseMove(viewer(), { buttons: 1, clientX: 100 + x, clientY: 100 + y }));
    act(() => Simulate.mouseUp(viewer()));
  };
  expect(button('Réinitialiser')).toBeUndefined();
  drag(false, 0, -100);
  expect(button('Réinitialiser')).toBeUndefined();
  drag(true, 18, -4);
  expect(viewer().textContent).toContain('Contraste 136\u00a0% · Luminosité 108\u00a0%');
  wheel(40);
  expect(viewer().textContent).toContain('Contraste 136');
  const { transform } = viewer().querySelector('img').style;
  const before = position();
  act(() => Simulate.mouseDown(button('Réinitialiser'), { button: 0, clientX: 0, clientY: 0 }));
  act(() => Simulate.mouseMove(viewer(), { buttons: 1, clientX: 0, clientY: 200 }));
  expect(position()).toBe(before);
  click(button('Réinitialiser'));
  expect(viewer().querySelector('img').style.filter).toBe('contrast(100%) brightness(100%)');
  expect(viewer().querySelector('img').style.transform).toBe(transform);
  expect(button('Réinitialiser')).toBeUndefined();
});

test('each viewer resets its own contrast', async () => {
  await mount();
  key(document.body, '2');
  ['left', 'right'].forEach(side => {
    act(() => Simulate.mouseDown(viewer(side), { button: 2, shiftKey: true, clientX: 100, clientY: 100 }));
    act(() => Simulate.mouseMove(viewer(side), { buttons: 1, clientX: 120, clientY: 100 }));
    act(() => Simulate.mouseUp(viewer(side)));
  });
  click(viewer('left').querySelector('button'));
  expect(viewer('left').querySelector('img').style.filter).toBe('contrast(100%) brightness(100%)');
  expect(viewer('right').querySelector('img').style.filter).toBe('contrast(140%) brightness(100%)');
});

test('images keep their native size until "Ajuster" is chosen, which clears zoom but not contrast', async () => {
  await mount();
  const image = viewer().querySelector('img');
  const container = host.querySelector('.container');
  Object.defineProperty(image, 'naturalWidth', { value: 648, configurable: true });
  Object.defineProperty(image, 'naturalHeight', { value: 512, configurable: true });
  act(() => { Simulate.load(image); });
  expect(image.style.getPropertyValue('--native-width')).toBe('648px');
  expect(image.style.getPropertyValue('--native-height')).toBe('512px');
  expect(container.className).toContain('nativeSize');
  const drag = shiftKey => {
    act(() => Simulate.mouseDown(viewer(), { button: 2, shiftKey, clientX: 100, clientY: 100 }));
    act(() => Simulate.mouseMove(viewer(), { buttons: 1, clientX: 110, clientY: 80 }));
    act(() => Simulate.mouseUp(viewer()));
  };
  drag(false);
  drag(true);
  expect(image.style.transform).not.toContain('scale(1)');
  click(button('Ajuster'));
  expect(container.className).not.toContain('nativeSize');
  expect(image.style.transform).toBe('scale(1) translate(0px, 0px)');
  expect(image.style.filter).toBe('contrast(120%) brightness(140%)');
  expect(localStorage.getItem('rifim.viewer.size.v1')).toBe('fit');
  click(button('Taille réelle'));
  expect(container.className).toContain('nativeSize');
});

test('phones keep images fitted to the screen', async () => {
  mobile = true;
  Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  await mount();
  expect(host.firstChild.className).not.toContain('nativeSize');
  expect(button('Ajuster')).toBeUndefined();
});

test('a drag released outside the page stops as soon as the mouse comes back without a button', async () => {
  await mount();
  const zoom = () => viewer().querySelector('img').style.transform;
  act(() => Simulate.mouseDown(viewer(), { button: 2, clientX: 100, clientY: 100 }));
  act(() => Simulate.mouseMove(viewer(), { buttons: 2, clientX: 100, clientY: 60 }));
  const zoomed = zoom();
  expect(zoomed).not.toContain('scale(1)');
  act(() => Simulate.mouseMove(viewer(), { buttons: 0, clientX: 100, clientY: 300 }));
  act(() => Simulate.mouseMove(viewer(), { buttons: 0, clientX: 100, clientY: 400 }));
  expect(zoom()).toBe(zoomed);
});
