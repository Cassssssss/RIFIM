// MPR : empile les coupes d'une séquence en volume et les recoupe dans les autres plans.
// Axes du volume : 0 = colonnes, 1 = lignes, 2 = coupes.

export const MIN_SLICES = 8;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
const clamp = (value, max) => Math.max(0, Math.min(max, value));

// Associe chaque axe du patient (x : droite→gauche, y : avant→arrière, z : bas→haut) à l'axe du volume le plus proche.
const patientAxes = (directions) => {
  const free = { patient: [0, 1, 2], volume: [0, 1, 2] };
  const axes = [];
  while (free.patient.length) {
    let best = null;
    free.patient.forEach(patient => free.volume.forEach(volume => {
      const value = directions[volume][patient];
      if (!best || Math.abs(value) > Math.abs(best.value)) best = { patient, volume, value };
    }));
    axes[best.patient] = { axis: best.volume, sign: best.value < 0 ? -1 : 1 };
    free.patient = free.patient.filter(axis => axis !== best.patient);
    free.volume = free.volume.filter(axis => axis !== best.volume);
  }
  return axes;
};

const knownGeometry = (slices) => {
  const { orientation, spacing } = slices[0];
  const row = orientation.slice(0, 3);
  const column = orientation.slice(3);
  const normal = cross(row, column);
  if (slices.some(slice => slice.orientation.some((value, i) => Math.abs(value - orientation[i]) > 0.02))) {
    throw new Error('Les coupes de cette séquence n\'ont pas toutes la même orientation : elles ne forment pas un volume.');
  }
  const sorted = slices.map(slice => ({ slice, depth: dot(slice.position, normal) })).sort((a, b) => a.depth - b.depth);
  const depths = sorted.map(({ depth }) => depth - sorted[0].depth);
  if (depths.some((depth, i) => i > 0 && depth - depths[i - 1] < 0.01)) {
    throw new Error('Plusieurs coupes de cette séquence sont au même endroit. Sépare les différents passages à l\'import pour pouvoir utiliser le MPR.');
  }
  // Scanner incliné : chaque coupe est décalée par rapport à la précédente. On mesure ce décalage depuis la coupe du milieu.
  const middle = sorted[Math.floor(sorted.length / 2)].slice.position;
  const shifts = [row, column].map((direction, axis) => (
    sorted.map(({ slice }) => dot(slice.position.map((value, i) => value - middle[i]), direction) / spacing[1 - axis])
  ));
  return {
    slices: sorted.map(({ slice }) => slice),
    depths,
    steps: [spacing[1], spacing[0]],
    shifts: shifts.some(axis => axis.some(shift => Math.abs(shift) > 0.5)) ? shifts : null,
    axes: patientAxes([row, column, normal]),
    known: true
  };
};

const PLANES = [
  { key: 'axial', label: 'Axial', fixed: 2, h: [0, 1], v: [1, 1], edges: ['D', 'G', 'A', 'P'] },
  { key: 'coronal', label: 'Coronal', fixed: 1, h: [0, 1], v: [2, -1], edges: ['D', 'G', 'H', 'B'] },
  { key: 'sagittal', label: 'Sagittal', fixed: 0, h: [1, 1], v: [2, -1], edges: ['A', 'P', 'H', 'B'] }
];

// Images sans position : leur plan est donné par « acquisition ». Le sens des coupes reste inconnu, d'où « reversed ».
// Par défaut, la première image est en haut (axial), à l'avant (coronal) ou à droite (sagittal).
const ASSUMED_AXES = {
  axial: (sign) => [{ axis: 0, sign: 1 }, { axis: 1, sign: 1 }, { axis: 2, sign: -sign }],
  coronal: (sign) => [{ axis: 0, sign: 1 }, { axis: 2, sign }, { axis: 1, sign: -1 }],
  sagittal: (sign) => [{ axis: 2, sign }, { axis: 0, sign: 1 }, { axis: 1, sign: -1 }]
};

// Le plan d'une série de JPG se lit en général dans son nom : « DESS 3D SAG », « T2COR », « TSE AX IW FS »…
export const guessAcquisition = (name) => {
  const text = name.toLowerCase();
  if (/(^|[^a-z])sag|sag([^a-z]|$)/.test(text)) return 'sagittal';
  if (/(^|[^a-z])(cort\d|coron(?!air)|frontal)|cor([^a-z]|$)/.test(text)) return 'coronal';
  return 'axial';
};

// Écart entre deux coupes, en pixels : une série couvre d'habitude une profondeur d'environ 70 % de la largeur de l'image.
const guessRatio = (columns, count) => Math.min((0.7 * columns) / count, columns / 40);

const buildPlanes = ({ axes, known }) => {
  const onVolume = ([patientAxis, direction]) => ({ axis: axes[patientAxis].axis, flip: axes[patientAxis].sign * direction < 0 });
  return PLANES
    // Droite et gauche ne sont écrites que si le DICOM les donne : on ne les invente pas.
    .map(({ fixed, h, v, edges, ...plane }) => ({ ...plane, edges: known ? edges : null, fixed: axes[fixed].axis, h: onVolume(h), v: onVolume(v) }))
    .sort((a, b) => (b.fixed === 2) - (a.fixed === 2)); // le plan d'acquisition d'abord : c'est la grande vue
};

// Ces options ne servent que si les images ne donnent pas leur position. ratio : écart entre deux coupes, en pixels.
export const buildVolume = (slices, { ratio: chosenRatio, reversed = false, acquisition = 'axial' } = {}) => {
  if (slices.length < MIN_SLICES) throw new Error(`Il faut au moins ${MIN_SLICES} coupes pour recouper une séquence.`);
  const { rows, columns } = slices[0];
  if (slices.some(slice => slice.rows !== rows || slice.columns !== columns)) {
    throw new Error('Les images de cette séquence n\'ont pas toutes la même taille : elles ne forment pas un volume.');
  }
  const known = slices.every(({ position, orientation, spacing }) => position && orientation && spacing?.every(value => value > 0));
  const ratio = chosenRatio || guessRatio(columns, slices.length);
  const geometry = known ? knownGeometry(slices) : {
    slices,
    depths: slices.map((_, index) => index * ratio),
    steps: [1, slices[0].aspect || 1],
    shifts: null,
    axes: ASSUMED_AXES[acquisition](reversed ? -1 : 1),
    ratio,
    known: false
  };
  const pixel = Math.min(...geometry.steps);
  const middle = geometry.slices[Math.floor(slices.length / 2)];
  const { samples, slope, intercept, inverted } = middle;
  const wantsHighest = Boolean(inverted) !== slope < 0;
  // Numéros d'origine : la coupe 12 du viewer reste la coupe 12 dans le MPR, même si le volume se lit dans l'autre sens.
  const rank = new Map(slices.map((slice, index) => [slice, index]));
  const numbers = geometry.slices.map(slice => rank.get(slice) + 1);
  const volume = {
    ...geometry,
    numbers,
    direction: numbers[0] > numbers[numbers.length - 1] ? -1 : 1,
    pixel,
    size: [columns, rows, slices.length],
    window: { center: middle.center, width: middle.width },
    inverted: Boolean(inverted),
    // Ce qui dépasse du volume est noir.
    empty: samples.reduce((found, value) => (wantsHighest ? Math.max(found, value) : Math.min(found, value))) * slope + intercept
  };
  return { ...volume, planes: buildPlanes(volume) };
};

// ==================== COORDONNÉES ====================
// position = [colonne, ligne, coupe], en indices du volume (la coupe peut être fractionnaire).

export const axisLength = ({ size, steps, depths, pixel }, axis) => Math.max(1, axis === 2
  ? Math.round(depths[depths.length - 1] / pixel) + 1
  : Math.round((size[axis] * steps[axis]) / pixel));

const sliceAt = (depths, depth) => {
  const last = depths.length - 1;
  if (depth <= 0) return 0;
  if (depth >= depths[last]) return last;
  let low = 0;
  let high = last;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (depths[middle] <= depth) low = middle; else high = middle;
  }
  return low + (depth - depths[low]) / (depths[high] - depths[low]);
};

const depthAt = (depths, index) => {
  const low = Math.floor(clamp(index, depths.length - 1));
  const high = Math.min(depths.length - 1, low + 1);
  return depths[low] + (depths[high] - depths[low]) * (index - low);
};

// Du pixel affiché vers l'indice dans le volume, et l'inverse. Le centre du premier pixel est à 0,5.
export const toIndex = (volume, { axis, flip }, output) => {
  const straight = flip ? axisLength(volume, axis) - output : output;
  return axis === 2
    ? sliceAt(volume.depths, (straight - 0.5) * volume.pixel)
    : clamp((straight * volume.pixel) / volume.steps[axis] - 0.5, volume.size[axis] - 1);
};

export const toOutput = (volume, { axis, flip }, index) => {
  const straight = axis === 2
    ? depthAt(volume.depths, index) / volume.pixel + 0.5
    : ((index + 0.5) * volume.steps[axis]) / volume.pixel;
  return flip ? axisLength(volume, axis) - straight : straight;
};

// ==================== RECOUPE ====================

// Valeurs (UH) d'un plan, prêtes à être fenêtrées. Interpolation linéaire entre les coupes, à leur écart réel.
export const samplePlane = (volume, plane, position) => {
  const { slices, size: [columns], shifts, empty } = volume;
  const width = axisLength(volume, plane.h.axis);
  const height = axisLength(volume, plane.v.axis);
  const values = new Float32Array(width * height);
  // On remplit le plan ligne par ligne, une ligne étant toujours lue dans une seule coupe.
  const linesAreRows = plane.v.axis === 2 || (plane.h.axis !== 2 && plane.v.axis === 1);
  const [outer, inner] = linesAreRows ? [plane.v, plane.h] : [plane.h, plane.v];
  const [outerLength, innerLength] = linesAreRows ? [height, width] : [width, height];
  const innerIndex = Float32Array.from({ length: innerLength }, (_, i) => toIndex(volume, inner, i + 0.5));
  const innerMax = volume.size[inner.axis] - 1;
  const stride = inner.axis === 0 ? 1 : columns;

  const readLine = (line) => {
    const sliceIndex = plane.fixed === 2 ? Math.round(position[2]) : line;
    const { samples, slope, intercept } = slices[sliceIndex];
    const outerAxis = plane.fixed === 2 ? outer.axis : plane.fixed;
    const across = (plane.fixed === 2 ? line : Math.round(position[plane.fixed]))
      - (shifts ? Math.round(shifts[outerAxis][sliceIndex]) : 0);
    const along = shifts ? shifts[inner.axis][sliceIndex] : 0;
    const output = new Float32Array(innerLength).fill(empty);
    if (across < 0 || across >= volume.size[outerAxis]) return output;
    const start = across * (outerAxis === 0 ? 1 : columns);
    for (let i = 0; i < innerLength; i += 1) {
      const index = innerIndex[i] - along;
      if (index < -0.5 || index > innerMax + 0.5) continue;
      const low = Math.max(0, Math.floor(index));
      const high = Math.min(innerMax, low + 1);
      const weight = Math.max(0, index - low);
      output[i] = (samples[start + low * stride] * (1 - weight) + samples[start + high * stride] * weight) * slope + intercept;
    }
    return output;
  };

  const lines = new Map();
  const line = (index) => {
    if (!lines.has(index)) {
      if (lines.size > 2) lines.delete(lines.keys().next().value);
      lines.set(index, readLine(index));
    }
    return lines.get(index);
  };
  const outerMax = volume.size[outer.axis] - 1;
  for (let o = 0; o < outerLength; o += 1) {
    const index = toIndex(volume, outer, o + 0.5);
    const low = Math.floor(index);
    const weight = index - low;
    const first = line(low);
    const second = weight > 0.001 ? line(Math.min(outerMax, low + 1)) : first;
    for (let i = 0; i < innerLength; i += 1) {
      values[linesAreRows ? o * width + i : i * width + o] = first[i] * (1 - weight) + second[i] * weight;
    }
  }
  return { width, height, values };
};

// Écart typique entre les coupes et écart le plus grand, en millimètres.
export const sliceGaps = ({ depths }) => {
  const gaps = depths.slice(1).map((depth, i) => depth - depths[i]).sort((a, b) => a - b);
  return { typical: gaps[Math.floor(gaps.length / 2)], largest: gaps[gaps.length - 1] };
};
