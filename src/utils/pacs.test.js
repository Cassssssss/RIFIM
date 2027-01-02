import axios from './axiosConfig';
import { openInPacs, PACS_URL } from './pacs';

jest.mock('./axiosConfig', () => ({ get: jest.fn() }));

const url = (name) => `https://rifim.lon1.digitaloceanspaces.com/rifim/cas/${name}`;
const caseDoc = { _id: 'abc', number: 28, title: 'Embolie pulmonaire', folders: ['Vide', 'Axial', 'Coronal'], images: { Axial: [url('a1.jpg'), url('a2.jpg')], Coronal: [url('c1.jpg')] } };
const flush = () => new Promise(resolve => setTimeout(resolve, 0));
let tab;
let port;
const ready = (from = {}) => window.dispatchEvent(Object.assign(new Event('message'), { source: tab, origin: PACS_URL, data: { pacs: 'pret' }, ...from }));

beforeEach(() => {
  tab = { postMessage: jest.fn() };
  port = { postMessage: jest.fn(), close: jest.fn() };
  global.MessageChannel = class { constructor() { this.port1 = port; this.port2 = {}; } };
  window.open = jest.fn(() => tab);
  axios.get.mockReset();
});
afterEach(() => { port.onmessage?.({ data: { fini: true } }); jest.useRealTimers(); });

test('donne au PACS les séquences et l’image regardée, sans le titre qui révèle le diagnostic', () => {
  openInPacs(caseDoc, { folder: 'Coronal', index: 0 }, jest.fn());
  expect(window.open).toHaveBeenCalledWith(`${PACS_URL}/#/rifim?de=${encodeURIComponent(window.location.origin)}`, '_blank');
  ready();
  const [message, target] = tab.postMessage.mock.calls[0];
  expect(target).toBe(PACS_URL);
  expect(message.cas).toEqual({ id: 'abc', nom: 'Cas 28', serie: 1, image: 0, series: [{ nom: 'Axial', images: ['a1.jpg', 'a2.jpg'] }, { nom: 'Coronal', images: ['c1.jpg'] }] });
  expect(JSON.stringify(message)).not.toMatch(/Embolie|token/);
});

test('ne répond ni à une autre page, ni à une autre adresse', () => {
  openInPacs(caseDoc, { folder: 'Axial', index: 1 }, jest.fn());
  ready({ source: {} });
  ready({ origin: 'https://autre-site.test' });
  ready({ data: { autre: 1 } });
  expect(tab.postMessage).not.toHaveBeenCalled();
  ready();
});

test('donne chaque image demandée, et signale celle qui manque', async () => {
  const octets = new ArrayBuffer(4);
  axios.get.mockResolvedValueOnce({ data: octets }).mockRejectedValueOnce(new Error('404'));
  openInPacs(caseDoc, { folder: 'Axial', index: 0 }, jest.fn());
  ready();
  port.onmessage({ data: { serie: 0, image: 1 } });
  await flush();
  expect(axios.get).toHaveBeenCalledWith('/cases/abc/pixels', { params: { folder: 'Axial', file: 'a2.jpg', kind: 'image' }, responseType: 'arraybuffer' });
  expect(port.postMessage).toHaveBeenLastCalledWith({ serie: 0, image: 1, octets }, [octets]);
  port.onmessage({ data: { serie: 1, image: 0 } });
  await flush();
  expect(port.postMessage).toHaveBeenLastCalledWith({ serie: 1, image: 0 });
});

test('prévient si le PACS n’est pas lancé ou si l’onglet est bloqué', () => {
  jest.useFakeTimers();
  const onProblem = jest.fn();
  openInPacs(caseDoc, { folder: 'Axial', index: 0 }, onProblem);
  jest.advanceTimersByTime(7000);
  expect(onProblem).not.toHaveBeenCalled();
  jest.advanceTimersByTime(2000);
  expect(onProblem).toHaveBeenCalledWith(expect.stringContaining('ne répond pas'));
  ready();
  window.open = jest.fn(() => null);
  openInPacs(caseDoc, { folder: 'Axial', index: 0 }, onProblem);
  expect(onProblem).toHaveBeenLastCalledWith(expect.stringContaining('bloqué'));
});
