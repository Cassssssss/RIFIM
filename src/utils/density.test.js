import { densityName, hasDensity, isCtDensity, maskSlice, packSlice, paintSlice, unpackSlice } from './density';
import { adjustWindow, presetOf } from './windowing';

const header = { rows: 3, columns: 4, slope: 2, intercept: -1000, center: 40, width: 400, inverted: false, aspect: 1, spacing: [0.7, 0.7], position: [1, 2, 3], orientation: [1, 0, 0, 0, 1, 0] };

test('les densités sont relues à l\'identique, valeurs extrêmes comprises', () => {
  [
    Int16Array.from([-32768, 32767, 0, -1, 5, -1024, 3071, 12, 32767, -32768, 7, 8]),
    Uint16Array.from([0, 65535, 1, 65534, 32768, 32767, 9, 0, 65535, 65535, 0, 42])
  ].forEach(samples => {
    const slice = { ...header, samples };
    const read = unpackSlice(packSlice(slice));
    expect(read.samples.constructor).toBe(samples.constructor);
    expect(read).toEqual(slice);
  });
});

test('un fichier coupé est refusé plutôt qu\'affiché de travers', () => {
  const bytes = packSlice({ ...header, samples: new Int16Array(12) });
  expect(() => unpackSlice(bytes.slice(0, -1))).toThrow('incomplètes');
});

test('un masque efface aussi les densités : aucun fenêtrage ne peut révéler ce qui est caché', () => {
  const samples = Int16Array.from([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]);
  const box = { x: 0.3, y: 0, width: 0.3, height: 0.5 };
  const masked = maskSlice({ ...header, samples }, [box]);
  expect([...masked.samples]).toEqual([10, 10, 10, 40, 50, 10, 10, 80, 90, 100, 110, 120]);
  expect(samples[1]).toBe(20);
  // Image inversée (MONOCHROME1) : le noir est la valeur la plus haute.
  expect(maskSlice({ ...header, inverted: true, samples }, [box]).samples[1]).toBe(120);
});

test('le fenêtrage suit la formule : noir en bas de fenêtre, blanc en haut', () => {
  const data = new Uint8ClampedArray(5 * 4);
  const slice = { ...header, slope: 1, intercept: 0, samples: Int16Array.from([-500, -160, 40, 240, 900]) };
  paintSlice(slice, { center: 40, width: 400 }, data);
  expect([0, 1, 2, 3, 4].map(i => data[i * 4])).toEqual([0, 0, 128, 255, 255]);
  paintSlice({ ...slice, inverted: true }, { center: 40, width: 400 }, data);
  expect([0, 4].map(i => data[i * 4])).toEqual([255, 0]);
});

test('le nom du fichier dit si une coupe a des densités et si c\'est un scanner', () => {
  expect(hasDensity(`rifim/1/T/${densityName('a-1-0001', 'CT')}.uuid.jpg`)).toBe(true);
  expect(isCtDensity(`${densityName('a', 'CT')}.uuid.jpg`)).toBe(true);
  expect(isCtDensity(`${densityName('a', 'MR')}.uuid.jpg`)).toBe(false);
  expect(hasDensity('rifim/1/T/1.uuid.jpg')).toBe(false);
  expect(hasDensity(undefined)).toBe(false);
});

test('vers la droite plus de contraste, vers le haut plus clair', () => {
  const next = adjustWindow({ center: 40, width: 400 }, 20, 10);
  expect(next.width).toBeLessThan(400);
  expect(next.center).toBeLessThan(40);
  expect(adjustWindow({ center: 0, width: 2 }, 5000, 0).width).toBe(1);
  expect([presetOf(null), presetOf({ center: 400, width: 1800 }), presetOf({ center: 1, width: 2 })]).toEqual(['default', 'bone', 'custom']);
});
