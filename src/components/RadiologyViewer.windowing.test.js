import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import RadiologyViewer from './RadiologyViewer';
import axios from '../utils/axiosConfig';

jest.mock('../utils/axiosConfig', () => ({ get: jest.fn() }));
// jsdom ne sait pas dessiner : on vérifie ce que le viewer demande d'afficher.
jest.mock('./WindowedImage', () => ({ folder, index, window }) => (
  <i data-testid="windowed">{JSON.stringify({ folder, index, center: window.center, width: window.width })}</i>
));
let mockMpr; // derniers réglages reçus par le MPR
jest.mock('./MprViewer', () => ({ folder, startWindow, ...rest }) => {
  mockMpr = rest;
  return <i data-testid="mpr">{JSON.stringify({ folder, startWindow })}</i>;
});

const series = (name, count) => Array.from({ length: count }, (_, i) => `https://example.test/rifim/1/${name}.${i}.jpg`);
const images = { Scanner: series('a.density-ct', 20), IRM: series('b.density', 20), Photos: series('c', 20), Courte: series('d.density-ct', 3) };
let host, root, mobile;
const button = text => [...host.querySelectorAll('button')].find(el => el.textContent.trim() === text);
const viewer = (side = 'single') => host.querySelector(`[data-viewer-side="${side}"]`);
const presets = (side) => viewer(side).querySelector('select');
const shown = () => JSON.parse(host.querySelector('[data-testid="windowed"]')?.textContent || 'null');
const mpr = () => JSON.parse(host.querySelector('[data-testid="mpr"]')?.textContent || 'null');
const click = element => act(() => Simulate.click(element));
const open = name => click([...host.querySelectorAll('#folder-thumbnails > div')].find(el => el.textContent === name));
const choose = (value) => act(() => Simulate.change(presets(), { target: { value }, currentTarget: { blur() {} } }));
const key = (value, options) => act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true, ...options })); });

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.ResizeObserver = class { observe() {} disconnect() {} }; // absent de jsdom
  global.CompressionStream = function CompressionStream() {};
  global.DecompressionStream = function DecompressionStream() {};
  localStorage.clear();
  mobile = false;
  Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
  window.matchMedia = jest.fn(query => ({ matches: query.includes('coarse') ? mobile : !mobile, addEventListener: jest.fn(), removeEventListener: jest.fn() }));
  axios.get.mockReset();
  axios.get.mockResolvedValue({ data: { folders: Object.keys(images), images, folderMainImages: {} } });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete global.CompressionStream;
  delete global.DecompressionStream;
});
const mount = () => act(async () => root.render(
  <MemoryRouter initialEntries={['/radiology-viewer/1']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes><Route path="/radiology-viewer/:caseId" element={<RadiologyViewer />} /></Routes>
  </MemoryRouter>
));

test('a CT preset applies to its own series, is shown, and can be reset', async () => {
  await mount();
  expect(shown()).toBeNull();
  choose('bone');
  expect(shown()).toEqual({ folder: 'Scanner', index: 0, center: 400, width: 1800 });
  expect(viewer().textContent).toContain('Centre 400 · Largeur 1800');
  open('IRM');
  expect(shown()).toBeNull();
  expect(viewer().textContent).not.toContain('Réinitialiser');
  open('Scanner');
  expect(shown().width).toBe(1800);
  click(button('Réinitialiser'));
  expect(shown()).toBeNull();
  expect(presets().value).toBe('default');
});

test('presets are only offered for CT densities, and nothing is downloaded until windowing is used', async () => {
  await mount();
  expect(presets()).not.toBeNull();
  open('IRM');
  expect(presets()).toBeNull();
  open('Photos');
  expect(presets()).toBeNull();
  expect(axios.get).toHaveBeenCalledTimes(1);
});

test('MPR opens the current series with its window, follows the chosen series and closes with a view key', async () => {
  await mount();
  choose('lung');
  click(button('MPR'));
  expect(mpr()).toEqual({ folder: 'Scanner', startWindow: { center: -600, width: 1500 } });
  expect(host.querySelector('#main-viewer').style.display).toBe('none');
  open('Photos');
  expect(mpr()).toEqual({ folder: 'Photos', startWindow: null });
  key('2');
  expect(mpr()).toBeNull();
  expect(viewer('left')).not.toBeNull();
  expect(host.querySelector('#main-viewer').style.display).toBe('');
});

test('MPR fills its panels without changing the size chosen for the normal viewer', async () => {
  await mount();
  const isNative = () => host.querySelector('.container').className.includes('nativeSize');
  expect(isNative()).toBe(true);
  click(button('MPR'));
  expect(isNative()).toBe(false);
  click(button('Taille réelle'));
  expect(isNative()).toBe(true);
  click(button('Ajuster'));
  expect(isNative()).toBe(false);
  click(button('Quitter le MPR'));
  expect(isNative()).toBe(true);
  expect(localStorage.getItem('rifim.viewer.size.v1')).toBeNull();
});

test('MPR is refused for a series that is too short', async () => {
  await mount();
  open('Courte');
  expect(button('MPR').disabled).toBe(true);
  expect(button('MPR').title).toContain('au moins 8 coupes');
});

test('phones keep the light JPG viewer', async () => {
  mobile = true;
  await mount();
  expect(presets()).toBeNull();
  expect(button('MPR')).toBeUndefined();
});

test('M opens MPR, A C S open it on their plane, V goes back, and copy or save shortcuts are left alone', async () => {
  await mount();
  key('m', { metaKey: true });
  key('c', { ctrlKey: true });
  key('s', { metaKey: true });
  expect(mpr()).toBeNull();
  key('m');
  expect(mpr()).toEqual({ folder: 'Scanner', startWindow: null });
  expect(mockMpr.startPlane).toBeNull();
  key('v');
  expect(mpr()).toBeNull();
  [['S', 'sagittal'], ['c', 'coronal'], ['a', 'axial']].forEach(([letter, plane]) => {
    key(letter);
    expect(mpr().folder).toBe('Scanner');
    expect(mockMpr.startPlane).toBe(plane);
    key('V');
    expect(mpr()).toBeNull();
  });
});

test('the tools menu picks a tool, explains it, and Escape or a second click puts it away', async () => {
  await mount();
  const hint = () => host.querySelector('[role="status"]');
  const tools = () => click(host.querySelector('button[aria-controls="viewer-tools"]'));
  const pick = async (name) => {
    tools();
    await act(async () => Simulate.click([...host.querySelectorAll('#viewer-tools button')].find(el => el.textContent.trim() === name)));
  };
  await pick('Règle');
  expect(host.querySelector('#viewer-tools')).toBeNull();
  expect(hint().textContent).toContain("Règle : glisse d'un point à l'autre");
  key('Escape');
  expect(hint()).toBeNull();
  await pick('Angle');
  click(button('Annuler'));
  expect(hint()).toBeNull();
  await pick('Angle');
  await pick('Angle');
  expect(hint()).toBeNull();
});

test('what a DICOM already says is not asked again: scale and plane are only offered for JPGs', async () => {
  await mount();
  const menu = () => host.querySelector('#viewer-tools').textContent;
  click(host.querySelector('button[aria-controls="viewer-tools"]'));
  expect(menu()).not.toContain('Étalonner');
  expect(menu()).not.toContain('Repères');
  key('m');
  expect(menu()).toContain('Repères (R)');
  expect(menu()).not.toContain('Ces images sont');
  open('Photos');
  expect(menu()).toContain('Étalonner');
  expect(mockMpr.layout).toEqual({ acquisition: 'axial', reversed: false });
  click(button('Sagittales'));
  click(button('Retourner'));
  expect(mockMpr.layout).toEqual({ acquisition: 'sagittal', reversed: true });
  click(button('Repères (R)'));
  expect(mockMpr.showLines).toBe(false);
  // Le choix appartient à cette séquence et survit à un rechargement.
  open('IRM');
  expect(mockMpr.layout.acquisition).toBe('axial');
  act(() => root.unmount());
  root = createRoot(host);
  await mount();
  open('Photos');
  key('m');
  expect(mockMpr.layout).toEqual({ acquisition: 'sagittal', reversed: true });
});

test('negative inverts the image without losing its contrast', async () => {
  await mount();
  const image = viewer().querySelector('img');
  click(host.querySelector('button[aria-controls="viewer-tools"]'));
  click(button('Négatif'));
  expect(image.style.filter).toBe('contrast(100%) brightness(100%) invert(1)');
  click(button('Négatif'));
  expect(image.style.filter).toBe('contrast(100%) brightness(100%)');
});
