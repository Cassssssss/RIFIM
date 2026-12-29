import { createSliceStore } from './sliceStore';

jest.mock('./axiosConfig', () => ({ __esModule: true, default: { get: jest.fn() } }));

const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const setup = () => {
  const requests = [];
  const store = createSliceStore('1', (folder, url) => new Promise((resolve, reject) => {
    requests.push({ url, answer: () => resolve({ url, samples: new Int16Array(4) }), fail: () => reject(new Error('coupure')) });
  }));
  return { store, requests, asked: () => requests.map(({ url }) => url) };
};
const names = (prefix, count) => Array.from({ length: count }, (_, i) => `${prefix}${i}`);

test('la coupe affichée passe devant celles préparées en avance, et n\'est jamais abandonnée', async () => {
  const { store, requests, asked } = setup();
  store.preload('T', names('a', 20));
  expect(asked()).toEqual(names('a', 8));
  const shown = store.load('T', 'vue');
  store.preload('T', names('b', 20)); // on a changé de coupe avant que la place se libère
  requests[0].answer();
  await settle();
  expect(asked()[8]).toBe('vue');
  requests[8].answer();
  expect((await shown).url).toBe('vue');
  await settle();
  expect(asked()[9]).toBe('b0');
  expect(asked()).not.toContain('a8');
});

test('une coupe n\'est téléchargée qu\'une fois, et un échec peut être retenté', async () => {
  const { store, requests } = setup();
  const [first, second] = [store.load('T', 'x'), store.load('T', 'x')];
  expect(requests).toHaveLength(1);
  requests[0].answer();
  expect(await first).toBe(await second);
  expect(store.peek('x').url).toBe('x');

  const lost = store.load('T', 'y');
  requests[1].fail();
  await expect(lost).rejects.toThrow('coupure');
  await settle();
  store.load('T', 'y');
  expect(requests).toHaveLength(3);
});

test('le volume complet arrive dans l\'ordre des coupes', async () => {
  const { store, requests } = setup();
  const urls = names('c', 12);
  const progress = [];
  const all = store.loadAll('T', urls, { onProgress: done => progress.push(done) });
  for (let i = 0; i < 12; i += 1) { requests[i].answer(); await settle(); }
  expect((await all).map(({ url }) => url)).toEqual(urls);
  expect(progress[progress.length - 1]).toBe(12);
});
