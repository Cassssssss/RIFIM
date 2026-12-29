import { angleAt, cobbAngle, describeMark, ellipseStats, valueAt } from './marks';

const close = (value, expected) => expect(value).toBeCloseTo(expected, 6);

test('les angles sont mesurés au sommet, et entre deux droites quel que soit leur sens', () => {
  close(angleAt([10, 0], [0, 0], [0, 10]), 90);
  close(angleAt([-10, 0], [0, 0], [10, 0]), 180);
  close(angleAt([10, 0], [0, 0], [-10, 10]), 135);
  close(cobbAngle([0, 0], [10, 0], [0, 50], [10, 60]), 45);
  close(cobbAngle([10, 0], [0, 0], [0, 50], [10, 60]), 45);
  close(cobbAngle([0, 0], [10, 0], [5, 80], [90, 80]), 0);
});

test('les valeurs sont lues dans l\'image, avec leur conversion', () => {
  const grid = { columns: 10, rows: 10, values: Int16Array.from({ length: 100 }, (_, i) => (i % 10 < 5 ? 0 : 100)), slope: 2, intercept: -100 };
  expect(valueAt(grid, [0.1, 0.5])).toBe(-100);
  expect(valueAt(grid, [1, 1])).toBe(100);
  expect(ellipseStats(grid, [[0, 0], [1, 1]])).toEqual({ mean: 0, deviation: 100, min: -100, max: 100 });
  expect(ellipseStats(grid, [[0.6, 0.2], [0.9, 0.8]])).toEqual({ mean: 100, deviation: 0, min: 100, max: 100 });
  expect(ellipseStats(grid, [[0.5, 0.5], [0.5, 0.5]])).toBeNull();
});

test('les mesures s\'écrivent en millimètres si l\'échelle est connue, sinon en pixels', () => {
  const image = { width: 200, height: 100, kind: 'gray' };
  const text = (tool, points, more) => describeMark(tool, points, { ...image, ...more }).map(line => line.replace(/\s/g, ' '));
  const line = [[0, 0], [0.3, 0.8]]; // 60 × 80 pixels : 100 pixels de long
  expect(text('distance', line)).toEqual(['100 px']);
  expect(text('distance', line, { mm: 0.425 })).toEqual(['42,5 mm']);
  expect(text('distance', line, { mm: 0.425, approximate: true })).toEqual(['≈ 42,5 mm']);
  expect(text('distance', line, { loading: true })).toEqual(['…']);
  expect(text('angle', [[0.5, 0], [0, 0], [0, 1]])).toEqual(['90,0°']);
  expect(text('angle', line)).toEqual([]);
  const box = [[0, 0], [0.5, 1]]; // cercle de 100 pixels de diamètre
  expect(text('area', box)).toEqual(['7 854 px²']);
  expect(text('area', box, { mm: 0.5 })).toEqual(['19,63 cm²']);
  const grid = { columns: 2, rows: 1, values: [40, 60] };
  expect(text('area', [[0, 0], [1, 1]], { mm: 0.5, kind: 'ct', grid })).toEqual(['39,27 cm²', 'Moyenne : 50 UH (± 10)', 'De 40 à 60']);
  expect(text('density', [[0.7, 0.5]], { kind: 'ct', grid })).toEqual(['60 UH']);
  expect(text('density', [[0.7, 0.5]], { kind: 'signal', grid })).toEqual(['Signal 60']);
  expect(text('density', [[0.7, 0.5]], { grid })).toEqual(['Gris 60 / 255']);
});
