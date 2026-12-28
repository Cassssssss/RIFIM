import { buildSeries, cleanName, sortSlices, uniqueNames } from './caseImport';

const AXIAL = [1, 0, 0, 0, 1, 0];
const slice = (values) => ({
  kind: 'dicom', path: `IM${values.instanceNumber}`, seriesUid: 's1', seriesNumber: 1, modality: 'MR',
  seriesDescription: 'AX T2', studyUid: 'e1', frames: 1, orientation: AXIAL, position: [0, 0, values.instanceNumber], ...values
});
const image = (path) => ({ kind: 'image', path });
const summary = (items) => buildSeries(items).map(({ name, items: slices }) => [name, slices.length]);

test('separates shuffled DICOM files into ordered series', () => {
  const files = [3, 1, 2].flatMap(n => [
    slice({ instanceNumber: n, seriesUid: 'b', seriesNumber: 5, seriesDescription: 'COR T1' }),
    slice({ instanceNumber: n, seriesUid: 'a', seriesNumber: 2, seriesDescription: 'SAG DP FS' })
  ]);
  const series = buildSeries(files);
  expect(series.map(({ name }) => name)).toEqual(['SAG DP FS', 'COR T1']);
  expect(series[0].items.map(({ instanceNumber }) => instanceNumber)).toEqual([1, 2, 3]);
});

test('sorts by anatomical position while keeping the console reading direction', () => {
  // Numérotation entrelacée, globalement de haut en bas.
  const files = [[1, 50], [2, 30], [3, 40], [4, 10], [5, 20]].map(([instanceNumber, z]) => slice({ instanceNumber, position: [0, 0, z] }));
  expect(sortSlices(files).map(({ position }) => position[2])).toEqual([50, 40, 30, 20, 10]);
});

test('falls back to instance numbers when positions repeat or are missing', () => {
  const repeated = [2, 1].map(n => slice({ instanceNumber: n, position: [0, 0, 0] }));
  const missing = [10, 9].map(n => slice({ instanceNumber: n, position: [] }));
  expect(sortSlices(repeated).map(({ instanceNumber }) => instanceNumber)).toEqual([1, 2]);
  expect(sortSlices(missing).map(({ instanceNumber }) => instanceNumber)).toEqual([9, 10]);
});

test('splits a diffusion series by b value but not a long perfusion', () => {
  const diffusion = [0, 1000].flatMap((bValue, volume) => [1, 2, 3].map(n => (
    slice({ instanceNumber: volume * 3 + n, position: [0, 0, n], bValue, seriesDescription: 'DWI' }))));
  expect(summary(diffusion)).toEqual([['DWI b0', 3], ['DWI b1000', 3]]);

  const perfusion = Array.from({ length: 40 }, (_, t) => slice({ instanceNumber: t, position: [0, 0, 0], temporalPosition: t, seriesDescription: 'PERF' }));
  expect(summary(perfusion)).toEqual([['PERF', 40]]);
});

test('expands multiframe files and unticks captures likely to show the patient name', () => {
  const [cine, dose] = buildSeries([
    slice({ instanceNumber: 1, seriesUid: 'us', modality: 'US', frames: 4, seriesDescription: 'CINE' }),
    slice({ instanceNumber: 1, seriesUid: 'dose', seriesNumber: 99, seriesDescription: 'Dose Report', burnedIn: true })
  ]);
  expect(cine.items.map(({ frame }) => frame)).toEqual([0, 1, 2, 3]);
  expect([cine.risk, cine.excluded]).toEqual(['medium', false]);
  expect([dose.risk, dose.excluded]).toEqual(['high', true]);
});

test('uses sub-folders as sequences for JPG exports, in natural order', () => {
  const series = buildSeries(['P/T2/10.jpg', 'P/T2/9.jpg', 'P/T1/1.jpg'].map(image));
  expect(series.map(({ name }) => name)).toEqual(['T1', 'T2']);
  expect(series[1].items.map(({ path }) => path)).toEqual(['P/T2/9.jpg', 'P/T2/10.jpg']);
});

test('splits loose JPG files by prefix and never reuses the root folder name', () => {
  expect(summary(['DUPONT Jean/T1_001.jpg', 'DUPONT Jean/T1_002.jpg', 'DUPONT Jean/T2_001.jpg', 'DUPONT Jean/T2_002.jpg'].map(image)))
    .toEqual([['T1', 2], ['T2', 2]]);
  expect(summary(['DUPONT Jean/a.jpg', 'DUPONT Jean/b.jpg'].map(image))).toEqual([['Séquence 1', 2]]);
});

test('ignores viewer icons shipped with a DICOM disc', () => {
  expect(summary([slice({ instanceNumber: 1 }), image('CD/VIEWER/icon.png')])).toEqual([['AX T2', 1]]);
});

test('produces names that are safe as database keys and URLs, without duplicates', () => {
  expect(cleanName('AX T1 3.0mm FS+GADO / #2')).toBe('AX T1 3,0mm FS plus GADO 2');
  expect(uniqueNames(['T1', 'T1', ''], ['T1'])).toEqual(['T1 (2)', 'T1 (3)', 'Séquence 3']);
});
