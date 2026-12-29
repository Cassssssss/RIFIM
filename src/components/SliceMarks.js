import React, { useEffect, useMemo, useState } from 'react';
import { kindOf } from '../utils/marks';
import MarksLayer from './MarksLayer';

const NEEDS_VALUES = ['area', 'density'];
const SLICE_AXIS = 2;
const same = (point) => point; // la visionneuse montre la coupe telle quelle

// Mesures dans la visionneuse. Un DICOM donne son échelle et ses densités ; un JPG, seulement ses niveaux de gris.
export default function SliceMarks({ store, folder, url, index, isDensity, elementRef, controls, annotations }) {
  const { tool, marks: allMarks, scales } = annotations;
  const [size, setSize] = useState({});
  const [loaded, setLoaded] = useState({});

  useEffect(() => {
    const element = elementRef.current;
    const update = () => setSize({ width: element.naturalWidth, height: element.naturalHeight });
    update();
    element.addEventListener('load', update);
    return () => element.removeEventListener('load', update);
  }, [elementRef]);

  const marks = useMemo(
    () => allMarks.filter(mark => mark.folder === folder && mark.fixed === SLICE_AXIS && mark.index === index),
    [allMarks, folder, index]
  );
  const tools = [tool, ...marks.map(mark => mark.tool)].filter(Boolean);
  // On ne télécharge les valeurs que si une mesure en a besoin.
  const isNeeded = isDensity ? tools.length > 0 : tools.some(name => NEEDS_VALUES.includes(name));

  useEffect(() => {
    if (!isNeeded || !url) return undefined;
    let current = true;
    const show = (slice) => { if (current) setLoaded({ url, slice }); };
    const ready = store.peek(url, !isDensity);
    if (ready) show(ready);
    else store.load(folder, url, { asImage: !isDensity }).then(show, () => show(null));
    return () => { current = false; };
  }, [store, folder, url, isDensity, isNeeded]);

  const slice = loaded.url === url ? loaded.slice : undefined;
  const spacing = isDensity && slice?.spacing?.every(value => value > 0) ? slice.spacing : null;
  const image = {
    ...size,
    mm: spacing ? spacing[1] * slice.columns / size.width : scales[folder],
    kind: kindOf(url, isDensity),
    loading: isNeeded && slice === undefined,
    grid: slice && { columns: slice.columns, rows: slice.rows, values: slice.samples, slope: slice.slope, intercept: slice.intercept }
  };

  return (
    <MarksLayer elementRef={elementRef} image={image} view={{ scale: controls.scale, x: controls.translateX, y: controls.translateY }}
      slice={{ folder, fixed: SLICE_AXIS, index }} marks={marks} toImage={same} fromImage={same}
      annotations={annotations} canCalibrate={!image.loading && !spacing} />
  );
}
