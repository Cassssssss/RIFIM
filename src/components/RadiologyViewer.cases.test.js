import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import RadiologyViewer from './RadiologyViewer';
import axios from '../utils/axiosConfig';
import { rememberList } from '../utils/caseList';

jest.mock('../utils/axiosConfig', () => ({ get: jest.fn(), put: jest.fn() }));
jest.mock('./WindowedImage', () => () => null);
jest.mock('./MprViewer', () => () => null);

const caseDoc = (id, extra) => ({
  _id: id, number: 10 + Number(id), answer: `Diagnostic ${id}`, folders: ['T1'], folderMainImages: {},
  images: { T1: [0, 1].map((i) => `https://example.test/${id}/${i}.jpg`) }, ...extra,
});
let host, root, docs, place;
const Spy = () => { place = useLocation(); return null; };
const find = (selector, text) => [...host.querySelectorAll(selector)].find((el) => el.textContent.trim().startsWith(text));
const click = (element) => act(async () => { Simulate.click(element); });
// Les liens passent par le routeur : il lui faut un vrai clic.
const follow = (element) => act(async () => { element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })); });
const key = (value) => act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true })); });
const nav = () => host.querySelector('.caseNav').textContent;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.ResizeObserver = class { observe() {} disconnect() {} };
  localStorage.clear();
  sessionStorage.clear();
  Object.defineProperty(window, 'innerWidth', { value: 1440, configurable: true });
  window.matchMedia = jest.fn((query) => ({ matches: !query.includes('coarse'), addEventListener: jest.fn(), removeEventListener: jest.fn() }));
  docs = { 1: caseDoc('1'), 2: caseDoc('2'), 3: caseDoc('3') };
  axios.get.mockReset();
  axios.put.mockReset();
  axios.put.mockResolvedValue({ data: {} });
  axios.get.mockImplementation(async (url) => ({ data: docs[url.split('/').pop()] || { cases: Object.values(docs) } }));
  jest.spyOn(console, 'error').mockImplementation(() => {});
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  console.error.mockRestore();
});
const mount = (id) => act(async () => root.render(
  <MemoryRouter initialEntries={[`/radiology-viewer/${id}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Spy />
    <Routes><Route path="/radiology-viewer/:caseId" element={<RadiologyViewer />} /><Route path="*" element={null} /></Routes>
  </MemoryRouter>
));

test('N et P suivent la liste retenue, dans son ordre, et le retour dit quel cas on quitte', async () => {
  rememberList('/public-cases', [docs[3], docs[1]]);
  await mount('3');
  expect(nav()).toContain('Cas partagés');
  expect(nav()).toContain('Cas 13');
  expect(nav()).toContain('1/2');
  await key('p'); // déjà le premier
  expect(place.pathname).toBe('/radiology-viewer/3');
  await key('n');
  expect(place.pathname).toBe('/radiology-viewer/1');
  expect(nav()).toContain('Cas 11');
  await key('n'); // déjà le dernier
  expect(place.pathname).toBe('/radiology-viewer/1');
  await key('p');
  expect(place.pathname).toBe('/radiology-viewer/3');
  await follow(host.querySelector('.caseBack'));
  expect(place.pathname).toBe('/public-cases');
  expect(place.state).toEqual({ keep: '3' });
});

test('ouvert par un lien direct, un cas retrouve sa place dans « Mes cas »', async () => {
  docs[2].isMine = true;
  await mount('2');
  expect(axios.get).toHaveBeenCalledWith('/cases/my?light=1');
  expect(nav()).toContain('Mes cas');
  expect(nav()).toContain('2/3');
});

test("la réponse ne se montre qu'à la demande, puis le résultat s'enregistre", async () => {
  await mount('1');
  expect(host.textContent).not.toContain('Diagnostic 1');
  await click(find('button', 'Réponse'));
  expect(host.textContent).not.toContain('Diagnostic 1');
  act(() => Simulate.change(host.querySelector('textarea'), { target: { value: ' Mon idée ' } }));
  await act(async () => Simulate.submit(host.querySelector('.responseBox form')));
  expect(host.textContent).toContain('Diagnostic 1');
  expect(host.textContent).toContain('Mon idée');
  await click(find('button', 'À revoir'));
  expect(axios.put).toHaveBeenCalledWith('/cases/1/attempt', { result: 'review', answer: 'Mon idée' });
  await follow(find('a', 'Cas suivant'));
  expect(place.pathname).toBe('/radiology-viewer/2');
  expect(host.textContent).not.toContain('Diagnostic 2');
});

test("un résultat refusé par le serveur n'est pas affiché comme enregistré", async () => {
  axios.put.mockRejectedValue(new Error('panne'));
  await mount('1');
  await click(find('button', 'Réponse'));
  await act(async () => Simulate.submit(host.querySelector('.responseBox form')));
  await click(find('button', 'Trouvé'));
  expect(host.querySelector('[data-result="found"]').getAttribute('aria-pressed')).toBe('false');
  expect(host.querySelector('[role="alert"]').textContent).toContain('Réessaie');
});

test("sans réponse, on le dit, et l'auteur peut l'ajouter", async () => {
  docs[1].answer = '  ';
  docs[1].isMine = true;
  await mount('1');
  await click(find('button', 'Réponse'));
  expect(host.textContent).toContain("Ce cas n'a pas encore de réponse.");
  expect(host.querySelector('[data-result]')).toBeNull();
  expect(find('a', 'Ajouter la réponse').getAttribute('href')).toBe('/cases-list?modifier=1');
});

test("le contexte clinique reste caché à l'ouverture", async () => {
  docs[1].clinicalInfo = 'Homme de 58 ans';
  await mount('1');
  expect(host.textContent).not.toContain('Homme de 58 ans');
  await click(find('button', 'Infos'));
  expect(host.textContent).toContain('Homme de 58 ans');
});
