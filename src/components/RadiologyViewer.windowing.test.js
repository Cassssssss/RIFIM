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
jest.mock('./MprViewer', () => ({ folder, startWindow }) => <i data-testid="mpr">{JSON.stringify({ folder, startWindow })}</i>);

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
const key = value => act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true })); });

beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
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
