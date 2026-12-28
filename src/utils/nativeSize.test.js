import { nativeCssSize, readNativeSize, SIZE_STORAGE_KEY } from './nativeSize';

test('one image pixel always covers a whole number of screen pixels', () => {
  const screenPixels = ratio => Math.round(nativeCssSize(648, ratio) * ratio * 1000) / 1000;
  expect([1, 1.25, 1.5, 0.8].map(screenPixels)).toEqual([648, 648, 648, 648]);
  expect([2, 1.8].map(screenPixels)).toEqual([1296, 1296]);
  expect(nativeCssSize(648, 1)).toBe(648);
  expect(nativeCssSize(648, 2)).toBe(648);
});

test('native size is the default and only "fit" turns it off', () => {
  localStorage.clear();
  expect(readNativeSize()).toBe(true);
  localStorage.setItem(SIZE_STORAGE_KEY, 'fit');
  expect(readNativeSize()).toBe(false);
  localStorage.setItem(SIZE_STORAGE_KEY, 'inconnu');
  expect(readNativeSize()).toBe(true);
});
