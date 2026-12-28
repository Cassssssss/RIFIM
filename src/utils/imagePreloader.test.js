import { aroundIndex, createPreloader, toCdnUrl, toOriginUrl } from './imagePreloader';

const images = { A: ['a0', 'a1', 'a2', 'a3', 'a4'], B: ['b0', 'b1', 'b2'], C: ['c0', 'c1'] };
let requests;
const RealImage = global.Image;

beforeEach(() => {
  requests = [];
  global.Image = class {
    set src(url) { if (url) { this.url = url; requests.push(this); } else this.cancelled = true; }
  };
});
afterEach(() => { global.Image = RealImage; });

const urls = () => requests.map(({ url }) => url);
const finishAll = () => { for (let i = 0; i < requests.length; i += 1) if (!requests[i].cancelled) requests[i].onload?.(); };
const create = (options) => createPreloader({ folders: ['A', 'B', 'C'], imagesOf: (folder) => images[folder], ...options });

test('les coupes proches passent en premier', () => {
  expect(aroundIndex(5, 2)).toEqual([2, 3, 1, 4, 0]);
  expect(aroundIndex(3, 0)).toEqual([0, 1, 2]);
});

test('la coupe affichée seule, puis sa séquence, puis les autres, sans doublon', () => {
  create().focus('B', 1);
  expect(urls()).toEqual(['b1']);
  finishAll();
  expect(urls()).toEqual(['b1', 'b2', 'b0', 'a0', 'a1', 'a2', 'a3', 'a4', 'c0', 'c1']);
});

test('ouvrir une autre séquence interrompt les téléchargements en cours', () => {
  const preloader = create();
  preloader.focus('A', 0);
  requests[0].onload();
  preloader.focus('B', 0);
  expect(requests.filter(({ cancelled }) => cancelled).map(({ url }) => url)).toEqual(['a1', 'a2', 'a3', 'a4']);
  finishAll();
  expect(new Set(urls()).size).toBe(10);
  expect(urls().indexOf('b2')).toBeLessThan(urls().lastIndexOf('a1'));
});

test('en vue double, les séquences visibles ne s\'interrompent pas', () => {
  const preloader = create();
  preloader.focus('A', 0, ['A', 'B']);
  requests[0].onload();
  preloader.focus('B', 0, ['A', 'B']);
  preloader.focus('A', 1, ['A', 'B']);
  expect(requests.some(({ cancelled }) => cancelled)).toBe(false);
});

test('sur téléphone, seules les séquences ouvertes sont chargées', () => {
  create({ onlyOpened: true }).focus('B', 0);
  finishAll();
  expect(urls()).toEqual(['b0', 'b1', 'b2']);
});

test('fermer le viewer arrête tout', () => {
  const preloader = create();
  preloader.focus('A', 0);
  preloader.stop();
  preloader.focus('B', 0);
  expect(requests).toHaveLength(1);
  expect(requests[0].cancelled).toBe(true);
});

test('une adresse du stockage passe par le CDN, et on sait revenir en arrière', () => {
  const origin = 'https://rifim.lon1.digitaloceanspaces.com/rifim/cas/T1/1.jpg';
  const cdn = 'https://rifim.lon1.cdn.digitaloceanspaces.com/rifim/cas/T1/1.jpg';
  expect(toCdnUrl(origin)).toBe(cdn);
  expect(toCdnUrl(cdn)).toBe(cdn);
  expect(toOriginUrl(cdn)).toBe(origin);
  expect(toCdnUrl('http://localhost:5002/uploads/1.jpg')).toBe('http://localhost:5002/uploads/1.jpg');
});
