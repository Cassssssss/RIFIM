import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, GripVertical } from 'lucide-react';
import { paintSlice, isCtDensity } from '../utils/density';
import { usesDensity } from '../utils/sliceStore';
import { adjustWindow } from '../utils/windowing';
import { nativeCssSize } from '../utils/nativeSize';
import { accumulateSlices } from '../utils/viewerSensitivity';
import { isShortcut, PLANE_KEYS } from '../utils/keyboard';
import { kindOf } from '../utils/marks';
import { axisLength, buildVolume, MIN_SLICES, samplePlane, sliceGaps, toIndex, toOutput } from '../utils/volume';
import WindowControls from './WindowControls';
import MarksLayer from './MarksLayer';
import styles from './RadiologyViewer.module.css';

const COLORS = { axial: '#f87171', coronal: '#4ade80', sagittal: '#60a5fa' };
const START_VIEW = { scale: 1, x: 0, y: 0 };
const GRAB_DISTANCE = 8; // en pixels d'écran, de chaque côté d'un repère
const DRAG_PER_SLICE = 8; // même course par coupe que le clic gauche du viewer
const CLICK_DISTANCE = 4; // en dessous, la souris a cliqué sans glisser
const millimeters = (value) => `${value.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} mm`;

// Un plan de coupe. Mêmes gestes que le viewer, sauf un clic gauche sur un repère : il le déplace au lieu de défiler.
function Plane({ volume, plane, position, window, view, showLines, negative, sensitivity, source, annotations, onPosition, onScroll, onView, onWindow, onDoubleClick, className, children }) {
  const canvasRef = useRef(null);
  const panelRef = useRef(null);
  const drag = useRef(null);
  const busy = useRef([false, false]); // les deux derniers clics gauches ont-ils servi à glisser ou à mesurer ?
  const remainder = useRef(0);
  const [hovered, setHovered] = useState(''); // axes des repères sous la souris : '', 'h', 'v' ou 'hv'
  const width = axisLength(volume, plane.h.axis);
  const height = axisLength(volume, plane.v.axis);
  const index = Math.round(position[plane.fixed]);
  const { inverted } = volume;

  const values = useMemo(
    () => samplePlane(volume, plane, [0, 1, 2].map(axis => (axis === plane.fixed ? index : 0))).values,
    [volume, plane, index]
  );

  useLayoutEffect(() => {
    const image = new ImageData(width, height);
    paintSlice({ samples: values, slope: 1, intercept: 0, inverted }, window, image.data);
    canvasRef.current.width = width;
    canvasRef.current.height = height;
    canvasRef.current.getContext('2d').putImageData(image, 0, 0);
  }, [values, window, width, height, inverted]);

  const scrollBy = useCallback((delta, threshold) => {
    const { steps, remainder: rest } = accumulateSlices(remainder.current, delta, threshold, sensitivity.scroll);
    remainder.current = rest;
    if (steps) onScroll(plane.fixed, steps);
  }, [plane, onScroll, sensitivity.scroll]);

  useEffect(() => {
    const panel = panelRef.current;
    const onWheel = (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        onView(plane.key, previous => ({ ...previous, scale: Math.max(0.1, Math.min(5, previous.scale * Math.exp(-event.deltaY * 0.001 * sensitivity.zoom))) }));
        return;
      }
      scrollBy(event.deltaY * (event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? 400 : 1), 40);
    };
    // React pose la molette en passif : il faut un écouteur natif pour bloquer le défilement de la page.
    panel.addEventListener('wheel', onWheel, { passive: false });
    return () => panel.removeEventListener('wheel', onWheel);
  }, [plane, onView, scrollBy, sensitivity.zoom]);

  // Place de la souris dans l'image, centrée dans son cadre sans être déformée (object-fit: contain).
  const pointerIn = (event) => {
    const box = canvasRef.current.getBoundingClientRect();
    const scale = Math.min(box.width / width, box.height / height);
    return {
      h: (event.clientX - box.left - (box.width - width * scale) / 2) / scale,
      v: (event.clientY - box.top - (box.height - height * scale) / 2) / scale,
      reach: GRAB_DISTANCE / scale
    };
  };

  const lineAt = (side) => toOutput(volume, plane[side], position[plane[side].axis]);

  const linesUnder = (event) => {
    if (!showLines || annotations.tool) return '';
    const pointer = pointerIn(event);
    const { h, v, reach } = pointer;
    if (h < -reach || h > width + reach || v < -reach || v > height + reach) return '';
    return ['h', 'v'].filter(side => Math.abs(lineAt(side) - pointer[side]) <= reach).join('');
  };

  // « offsets » garde l'écart entre la souris et le repère saisi, qui ne saute donc pas au clic.
  const moveLines = (event, offsets) => {
    const pointer = pointerIn(event);
    onPosition(Object.fromEntries(Object.entries(offsets).map(([side, offset]) => (
      [plane[side].axis, toIndex(volume, plane[side], pointer[side] + offset)]
    ))));
  };

  const onPointerDown = (event) => {
    if (event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    remainder.current = 0;
    const lines = event.button === 0 && !event.shiftKey ? linesUnder(event) : '';
    const pointer = pointerIn(event);
    drag.current = {
      startX: event.clientX,
      startY: event.clientY,
      mode: event.button === 2 ? (event.shiftKey ? 'window' : 'zoom') : event.shiftKey ? 'pan' : lines ? 'lines' : 'scroll',
      offsets: Object.fromEntries([...lines].map(side => [side, lineAt(side) - pointer[side]])),
      x: event.clientX,
      y: event.clientY
    };
    setHovered(lines);
  };

  const onPointerMove = (event) => {
    // Un clic relâché hors de la page n'est pas toujours signalé : sans bouton enfoncé, le geste est fini.
    if (!event.buttons) drag.current = null;
    if (!drag.current) {
      setHovered(event.target.closest('button, select, [data-mark]') ? '' : linesUnder(event));
      return;
    }
    const { mode, offsets, x, y, startX, startY } = drag.current;
    const deltaX = event.clientX - x;
    const deltaY = event.clientY - y;
    drag.current = { ...drag.current, x: event.clientX, y: event.clientY };
    if (Math.hypot(event.clientX - startX, event.clientY - startY) > CLICK_DISTANCE) busy.current[1] = true;
    if (mode === 'lines') {
      if (busy.current[1]) moveLines(event, offsets); // une main qui tremble en cliquant ne décale pas le repère
    }
    else if (mode === 'scroll') scrollBy(deltaY, DRAG_PER_SLICE);
    else if (mode === 'pan') onView(plane.key, previous => ({ ...previous, x: previous.x + deltaX * sensitivity.pan, y: previous.y + deltaY * sensitivity.pan }));
    else if (mode === 'zoom') onView(plane.key, previous => ({ ...previous, scale: Math.max(0.1, Math.min(5, previous.scale * Math.exp(-deltaY * 0.001 * sensitivity.zoom))) }));
    else onWindow(deltaX, -deltaY);
  };

  const release = () => { drag.current = null; };
  const isAcquired = plane.fixed === 2;
  const number = isAcquired ? volume.numbers[index] : index + 1;
  const grabbable = showLines ? hovered : '';

  // ---- Mesures ----
  const { folder, kind, scale } = source;
  const slice = { folder, fixed: plane.fixed, index: isAcquired ? number - 1 : index }; // même numéro que dans la visionneuse
  const marks = annotations.marks.filter(mark => mark.folder === folder && mark.fixed === slice.fixed && mark.index === slice.index);
  const sides = [[plane.h, width], [plane.v, height]];
  const shiftOf = (axis) => (isAcquired && volume.shifts ? volume.shifts[axis][index] : 0);
  const toImage = (point) => sides.map(([side, length]) => (
    toOutput(volume, side, side.axis === 2 ? point[2] : point[side.axis] * volume.size[side.axis] - 0.5 + shiftOf(side.axis)) / length
  ));
  const fromImage = (at) => {
    const point = [0, 0, 0];
    sides.forEach(([side, length], i) => {
      const value = toIndex(volume, side, at[i] * length);
      point[side.axis] = side.axis === 2 ? value : (value - shiftOf(side.axis) + 0.5) / volume.size[side.axis];
    });
    return point;
  };
  // L'écart entre les coupes d'un JPG est estimé : dans ses recoupes, les mesures sont approximatives.
  const isEstimated = !volume.known && !isAcquired;
  const image = {
    width, height, kind,
    mm: volume.known ? volume.pixel : scale && scale * volume.pixel,
    approximate: isEstimated,
    grid: { columns: width, rows: height, values }
  };

  return (
    <div
      ref={panelRef}
      className={`${styles.viewer} ${styles.mprPlane} ${className}`}
      data-mpr-plane={plane.key}
      style={{ cursor: { h: 'ew-resize', v: 'ns-resize', hv: 'move' }[grabbable] }}
      onPointerDownCapture={(event) => { if (event.button === 0) busy.current = [busy.current[1], Boolean(annotations.tool)]; }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={() => setHovered('')}
      onDoubleClick={(event) => {
        // Ni deux glissements rapides pour défiler, ni le clic qui finit une mesure ne font un double-clic.
        if (event.shiftKey || busy.current.includes(true) || event.target.closest('button, select, input')) return;
        onDoubleClick(plane.key);
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div
        className={styles.mprStage}
        style={{
          transform: `scale(${view.scale}) translate(${view.x}px, ${view.y}px)`,
          '--native-width': `${nativeCssSize(width)}px`,
          '--native-height': `${nativeCssSize(height)}px`
        }}
      >
        <canvas ref={canvasRef} className={styles.image} style={negative ? { filter: 'invert(1)' } : undefined} role="img" aria-label={`${plane.label}, coupe ${number}`} />
        {showLines && (
          <svg className={`${styles.image} ${styles.mprLines}`} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            {volume.planes.map((other) => {
              if (other.key === plane.key) return null;
              const side = other.fixed === plane.h.axis ? 'h' : 'v';
              const at = lineAt(side);
              const ends = side === 'h' ? { x1: at, x2: at, y1: 0, y2: height } : { x1: 0, x2: width, y1: at, y2: at };
              return <line key={other.key} {...ends} stroke={COLORS[other.key]} data-grabbable={grabbable.includes(side) || undefined} />;
            })}
          </svg>
        )}
      </div>
      <MarksLayer elementRef={canvasRef} image={image} view={view} slice={slice} marks={marks} toImage={toImage} fromImage={fromImage}
        annotations={annotations} canCalibrate={source.canCalibrate && isAcquired} />
      <div className={styles.mprLabel}>
        <span className={styles.mprDot} style={{ background: COLORS[plane.key] }} />
        {!isAcquired && source.warning && <AlertTriangle size={14} aria-label="Recoupe approximative" />}
        <span className={styles.mprLabelText}>
          {plane.label} - {number}/{volume.size[plane.fixed]}{!isAcquired && source.note && ` · ${source.note}`}
        </span>
      </div>
      {plane.edges?.map((letter, i) => (
        <span key={letter} className={`${styles.mprEdge} ${styles[['edgeLeft', 'edgeRight', 'edgeTop', 'edgeBottom'][i]]}`}>{letter}</span>
      ))}
      {children}
    </div>
  );
}

// Le plan demandé passe dans la grande vue, à la place de celui qui s'y trouve.
const bringFirst = (keys, key) => {
  const place = keys.indexOf(key);
  if (place < 1) return keys;
  return keys.map((other, i) => (i === 0 ? key : i === place ? keys[0] : other));
};

// layout = { acquisition, reversed } : le plan et le sens des images, que seul un DICOM indique lui-même.
export default function MprViewer({
  store, folder, urls, startWindow, startPlane, sensitivity, nativeSize, layout, showLines, onToggleLines, negative, annotations
}) {
  const [loaded, setLoaded] = useState(0);
  const [slices, setSlices] = useState(null);
  const [error, setError] = useState('');
  const [position, setPosition] = useState(null);
  const [window, setWindow] = useState(startWindow);
  const [views, setViews] = useState({});
  const [wanted, setWanted] = useState(startPlane); // plan demandé avant que les coupes soient chargées
  const [chosenOrder, setOrder] = useState(null); // plan de la grande vue, puis ceux des deux petites
  const [solo, setSolo] = useState(null); // plan affiché seul, après un double-clic
  const [soloViews, setSoloViews] = useState({}); // son zoom à part : au retour, les trois vues sont telles qu'on les a laissées
  const [carried, setCarried] = useState(null); // recoupe en train d'être glissée vers une autre vue
  const dropped = useRef(false); // le navigateur envoie aussi un clic à la fin d'un glissement : il ne compte pas
  const [, refresh] = useState(0);

  // Toutes les coupes doivent être du même type : des densités et des niveaux de gris ne se mélangent pas.
  const asImage = !urls.every(usesDensity);
  const { acquisition, reversed } = layout;

  useEffect(() => {
    if (urls.length < MIN_SLICES) {
      setError(`Il faut au moins ${MIN_SLICES} coupes pour recouper une séquence. Celle-ci en a ${urls.length}.`);
      return undefined;
    }
    let cancelled = false;
    store.loadAll(folder, urls, { asImage, onProgress: (done) => { if (!cancelled) setLoaded(done); }, isCancelled: () => cancelled })
      .then(result => { if (!cancelled) setSlices(result); })
      .catch(() => {
        cancelled = true;
        setError('Impossible de charger toutes les coupes. Vérifie ta connexion, puis rouvre le MPR.');
      });
    return () => { cancelled = true; };
  }, [store, folder, urls, asImage]);

  const { volume, problem } = useMemo(() => {
    if (!slices) return {};
    try {
      return { volume: buildVolume(slices, { acquisition, reversed }) };
    } catch (reason) {
      return { problem: reason.message };
    }
  }, [slices, acquisition, reversed]);

  useEffect(() => {
    if (volume) setPosition(previous => previous || volume.size.map(length => Math.floor(length / 2)));
  }, [volume]);

  // Le zoom du navigateur ou un changement d'écran modifie la taille d'un pixel.
  useEffect(() => {
    const update = () => refresh(count => count + 1);
    globalThis.addEventListener('resize', update);
    return () => globalThis.removeEventListener('resize', update);
  }, []);

  // Une fois leur plan corrigé, les images d'origine reviennent dans la grande vue.
  const shownAcquisition = useRef(acquisition);
  useEffect(() => {
    if (shownAcquisition.current === acquisition) return;
    shownAcquisition.current = acquisition;
    setWanted(null);
    setOrder(null);
    setViews({});
    setSolo(previous => previous && acquisition);
    setSoloViews({});
  }, [acquisition]);

  const order = chosenOrder || (volume ? bringFirst(volume.planes.map(plane => plane.key), wanted) : []);
  const mainKey = solo || order[0];

  // Le zoom était réglé pour l'ancienne case : dans la nouvelle, l'image repart à la bonne taille.
  const swap = (a, b) => {
    if (a === b) return;
    setOrder(order.map(key => (key === a ? b : key === b ? a : key)));
    setViews(previous => ({ ...previous, [a]: START_VIEW, [b]: START_VIEW }));
  };

  // Le plan demandé passe dans la grande vue ou, si une vue est affichée seule, prend sa place.
  const show = (key) => {
    if (solo) setSolo(key);
    else swap(key, mainKey);
  };

  const toggleSolo = (key) => {
    setSolo(solo ? null : key);
    setSoloViews({});
  };

  // Comme dans le viewer, « Ajuster » et « Taille réelle » repartent d'une image centrée et sans zoom.
  useEffect(() => {
    setViews({});
    setSoloViews({});
  }, [nativeSize]);

  const move = useCallback((changes) => {
    setPosition(previous => previous.map((value, axis) => (axis in changes ? Math.round(changes[axis]) : value)));
  }, []);

  const scroll = useCallback((axis, steps) => {
    const direction = axis === 2 ? volume.direction : 1;
    setPosition(previous => previous.map((value, i) => (
      i === axis ? Math.max(0, Math.min(volume.size[axis] - 1, value + steps * direction)) : value
    )));
  }, [volume]);

  const changeView = useCallback((key, update) => {
    (solo ? setSoloViews : setViews)(previous => ({ ...previous, [key]: update(previous[key] || START_VIEW) }));
  }, [solo]);

  const changeWindow = useCallback((deltaX, deltaY) => {
    setWindow(previous => adjustWindow(previous || volume.window, deltaX, deltaY, sensitivity.contrast));
  }, [volume, sensitivity.contrast]);

  useEffect(() => {
    const onKeyDown = (event) => {
      const letter = isShortcut(event) && event.key?.toLowerCase();
      if (letter === 'r') {
        onToggleLines();
        return;
      }
      if (PLANE_KEYS[letter]) {
        if (volume) show(PLANE_KEYS[letter]);
        else setWanted(PLANE_KEYS[letter]);
        return;
      }
      if (!volume || event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      scroll(volume.planes.find(plane => plane.key === mainKey).fixed, event.key === 'ArrowDown' ? 1 : -1);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  });

  if (error || problem) return <div className={styles.mprMessage} role="alert"><p>{error || problem}</p></div>;
  if (!volume || !position) {
    return (
      <div className={styles.mprMessage} aria-live="polite">
        <p>Préparation du MPR… {loaded} / {urls.length} coupes</p>
        <progress aria-label="Chargement des coupes" max={urls.length} value={loaded} />
      </div>
    );
  }

  const planeOf = (key) => volume.planes.find(plane => plane.key === key);
  const planeUnder = (event) => (
    document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-mpr-plane]')?.dataset.mprPlane
  );

  const hasMoved = (event) => Math.hypot(event.clientX - carried.startX, event.clientY - carried.startY) > CLICK_DISTANCE;

  // Poignée d'une petite vue : on la glisse sur une autre vue, ou on clique pour viser la grande.
  const renderHandle = (key) => (
    <button
      type="button"
      className={styles.mprHandle}
      aria-label={`Mettre « ${planeOf(key).label} » dans la grande vue`}
      title="Glisse vers la grande vue"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        dropped.current = false;
        setCarried({ plane: key, startX: event.clientX, startY: event.clientY });
      }}
      onPointerMove={(event) => {
        if (!event.buttons) {
          setCarried(null); // relâchée hors de la page
        } else if (carried && (carried.moved || hasMoved(event))) {
          setCarried({ ...carried, moved: true, x: event.clientX, y: event.clientY, over: planeUnder(event) });
        }
      }}
      onPointerUp={(event) => {
        if (!carried) return;
        dropped.current = Boolean(carried.moved || hasMoved(event));
        const target = dropped.current && planeUnder(event);
        if (target) swap(key, target);
        setCarried(null);
      }}
      onPointerCancel={() => setCarried(null)}
      onClick={(event) => {
        // Le second clic d'un double-clic tomberait sur la vue qui vient d'arriver, et annulerait l'échange.
        if (!dropped.current && !(event.detail > 1)) swap(key, mainKey);
        dropped.current = false;
      }}
    >
      <GripVertical size={18} aria-hidden="true" />
    </button>
  );

  const gaps = volume.known && sliceGaps(volume);
  const isIrregular = gaps && gaps.largest > gaps.typical * 1.5;
  const spacing = !volume.known && slices[0].spacing?.every(value => value > 0) ? slices[0].spacing : null; // taille des pixels connue, mais pas la position des coupes
  const source = {
    folder,
    kind: kindOf(urls[0], !asImage),
    scale: spacing ? spacing[1] : annotations.scales[folder],
    canCalibrate: !volume.known && !spacing,
    warning: Boolean(isIrregular),
    note: !volume.known ? 'proportions estimées'
      : isIrregular ? `écarts irréguliers, jusqu'à ${millimeters(gaps.largest)} : recoupe approximative`
        : `une coupe tous les ${millimeters(gaps.typical)}`
  };

  return (
    <div className={styles.mpr}>
      <div className={`${styles.mprPlanes} ${solo ? styles.mprSolo : ''}`}>
        {order.map((key) => (
          <Plane
            key={key}
            className={`${key === mainKey ? styles.mprMain : ''} ${carried?.over === key && carried.plane !== key ? styles.mprDrop : ''}`}
            volume={volume}
            plane={planeOf(key)}
            position={position}
            window={window || volume.window}
            view={(solo ? soloViews : views)[key] || START_VIEW}
            showLines={showLines}
            negative={negative}
            source={source}
            annotations={annotations}
            sensitivity={sensitivity}
            onPosition={move}
            onScroll={scroll}
            onView={changeView}
            onWindow={changeWindow}
            onDoubleClick={toggleSolo}
          >
            {key === mainKey ? (
              <WindowControls window={window} onReset={() => setWindow(null)}
                onWindow={!asImage && isCtDensity(urls[0]) ? setWindow : undefined} />
            ) : renderHandle(key)}
          </Plane>
        ))}
      </div>
      {carried?.moved && (
        <div className={styles.mprCarried} style={{ left: carried.x, top: carried.y }} aria-hidden="true">
          <span className={styles.mprDot} style={{ background: COLORS[carried.plane] }} />
          {planeOf(carried.plane).label}
        </div>
      )}
    </div>
  );
}
