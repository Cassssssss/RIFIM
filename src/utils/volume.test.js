import { axisLength, buildVolume, samplePlane, sliceGaps, toIndex, toOutput } from './volume';

// Volume fictif dont la valeur dépend seulement de la place dans le patient : on connaît la réponse en tout point.
const COLUMNS = 20;
const ROWS = 16;
const valueAt = ([x, y, z]) => 1000 + 3 * x + 5 * y + 7 * z;
const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const along = (origin, ...moves) => origin.map((value, i) => value + moves.reduce((sum, [direction, length]) => sum + direction[i] * length, 0));

const stack = ({ row, column, depths, spacing = [1, 1], tilt = 0 }) => {
  const normal = cross(row, column);
  return depths.map(depth => {
    const position = along([0, 0, 0], [normal, depth], [column, depth * tilt]);
    const samples = new Float32Array(ROWS * COLUMNS);
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLUMNS; c += 1) {
        samples[r * COLUMNS + c] = valueAt(along(position, [row, c * spacing[1]], [column, r * spacing[0]]));
      }
    }
    return { rows: ROWS, columns: COLUMNS, samples, slope: 1, intercept: 0, center: 0, width: 1, inverted: false, aspect: 1, spacing, position, orientation: [...row, ...column] };
  });
};

const AXIAL = { row: [1, 0, 0], column: [0, 1, 0] };
const regular = Array.from({ length: 10 }, (_, i) => i * 2);
const middle = ({ size }) => size.map(length => Math.floor(length / 2));

// Pente mesurée au centre d'un plan : elle doit être celle du patient, dans le bon sens.
const slopes = (volume, key) => {
  const { width, height, values } = samplePlane(volume, volume.planes.find(plane => plane.key === key), middle(volume));
  const x = Math.floor(width / 2);
  const y = Math.floor(height / 2);
  const at = (u, v) => values[v * width + u];
  return [at(x + 1, y) - at(x, y), at(x, y + 1) - at(x, y)].map(value => Math.round(value * 100) / 100);
};

test.each([
  ['axiale', AXIAL],
  ['axiale, patient sur le ventre', { row: [-1, 0, 0], column: [0, -1, 0] }],
  ['coronale', { row: [1, 0, 0], column: [0, 0, -1] }],
  ['sagittale', { row: [0, 1, 0], column: [0, 0, -1] }]
])('acquisition %s : les trois plans sont orientés comme en radiologie', (_, orientation) => {
  [regular, [...regular].reverse()].forEach(depths => {
    const volume = buildVolume(stack({ ...orientation, depths }));
    expect(volume.known).toBe(true);
    // x va vers la gauche du patient (à droite de l'écran), y vers l'arrière, z vers la tête (en haut).
    expect(slopes(volume, 'axial')).toEqual([3, 5]);
    expect(slopes(volume, 'coronal')).toEqual([3, -7]);
    expect(slopes(volume, 'sagittal')).toEqual([5, -7]);
  });
});

test('la grande vue est le plan d\'acquisition, avec les numéros de coupe d\'origine', () => {
  const volume = buildVolume(stack({ row: [0, 1, 0], column: [0, 0, -1], depths: [...regular].reverse() }));
  expect(volume.planes[0].key).toBe('sagittal');
  expect(volume.numbers[0]).toBe(10);
  expect(volume.direction).toBe(-1);
});

test('écart irrégulier entre les coupes : les proportions restent justes', () => {
  const depths = [0, 1, 2, 3, 9, 10, 11, 12, 13, 14];
  const volume = buildVolume(stack({ ...AXIAL, depths }));
  const plane = volume.planes.find(({ key }) => key === 'coronal');
  const { width, height, values } = samplePlane(volume, plane, middle(volume));
  expect(height).toBe(15);
  const column = Array.from({ length: height }, (_, v) => values[v * width + 4]);
  column.slice(1).forEach((value, i) => expect(value - column[i]).toBeCloseTo(-7, 2));
  expect(sliceGaps(volume)).toEqual({ typical: 1, largest: 6 });
});

test('scanner incliné : les recoupes sont redressées', () => {
  const volume = buildVolume(stack({ ...AXIAL, depths: regular, tilt: 0.5 }));
  expect(volume.shifts).not.toBeNull();
  expect(slopes(volume, 'coronal')).toEqual([3, -7]);
});

test('pixels non carrés : un millimètre a la même taille dans les deux sens', () => {
  const volume = buildVolume(stack({ ...AXIAL, depths: regular, spacing: [2, 1] }));
  expect(axisLength(volume, 1)).toBe(ROWS * 2);
  expect(slopes(volume, 'axial')).toEqual([3, 5]);
});

test('cliquer puis redessiner le repère revient au même endroit', () => {
  const volume = buildVolume(stack({ ...AXIAL, depths: [0, 1, 2, 3, 9, 10, 11, 12, 13, 14] }));
  volume.planes.forEach(plane => [plane.h, plane.v].forEach(axis => {
    for (let index = 0; index < volume.size[axis.axis]; index += 1) {
      expect(toIndex(volume, axis, toOutput(volume, axis, index))).toBeCloseTo(index, 5);
    }
  }));
});

test('JPG sans position : l\'écart est réglable et le plan n\'est pas inventé', () => {
  const images = stack({ ...AXIAL, depths: regular }).map(slice => ({ ...slice, position: null, orientation: null, spacing: null }));
  const volume = buildVolume(images, { ratio: 3 });
  expect(volume.known).toBe(false);
  expect(volume.planes.map(({ label }) => label)).toEqual(['Images d\'origine', 'Recoupe horizontale', 'Recoupe verticale']);
  expect(axisLength(volume, 2)).toBe(28);
  const top = (options) => {
    const recut = buildVolume(images, { ratio: 3, ...options });
    return samplePlane(recut, recut.planes[1], middle(recut)).values[0];
  };
  const row = middle(volume)[1] * COLUMNS;
  expect(top({})).toBeCloseTo(images[0].samples[row], 2);
  expect(top({ reversed: true })).toBeCloseTo(images[9].samples[row], 2);
});

test('ce qui n\'est pas un volume est refusé avec une explication', () => {
  const slices = stack({ ...AXIAL, depths: regular });
  const change = (index, values) => slices.map((slice, i) => (i === index ? { ...slice, ...values } : slice));
  expect(() => buildVolume(slices.slice(0, 5))).toThrow('au moins 8');
  expect(() => buildVolume(change(3, { rows: 15 }))).toThrow('même taille');
  expect(() => buildVolume(change(3, { orientation: [0, 1, 0, 0, 0, -1] }))).toThrow('même orientation');
  expect(() => buildVolume(change(3, { position: slices[2].position }))).toThrow('même endroit');
});
