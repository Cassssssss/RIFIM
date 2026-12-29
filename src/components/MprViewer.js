import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Crosshair } from 'lucide-react';
import { paintSlice, isCtDensity } from '../utils/density';
import { usesDensity } from '../utils/sliceStore';
import { adjustWindow } from '../utils/windowing';
import { nativeCssSize } from '../utils/nativeSize';
import { accumulateSlices } from '../utils/viewerSensitivity';
import { axisLength, buildVolume, MIN_SLICES, samplePlane, sliceGaps, toIndex, toOutput } from '../utils/volume';
import WindowControls from './WindowControls';
import styles from './RadiologyViewer.module.css';

const COLORS = ['#f87171', '#4ade80', '#60a5fa'];
const START_VIEW = { scale: 1, x: 0, y: 0 };
const millimeters = (value) => `${value.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} mm`;

// Un plan de coupe. Clic : place les repères ; molette : défile ; mêmes gestes que le viewer pour le reste.
function Plane({ volume, plane, position, window, view, showLines, sensitivity, onPosition, onScroll, onView, onWindow, className, children }) {
  const canvasRef = useRef(null);
  const panelRef = useRef(null);
  const drag = useRef(null);
  const remainder = useRef(0);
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

  useEffect(() => {
    const panel = panelRef.current;
    const onWheel = (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        onView(plane.key, previous => ({ ...previous, scale: Math.max(0.1, Math.min(5, previous.scale * Math.exp(-event.deltaY * 0.001 * sensitivity.zoom))) }));
        return;
      }
      const delta = event.deltaY * (event.deltaMode === 1 ? 40 : event.deltaMode === 2 ? 400 : 1);
      const moved = accumulateSlices(remainder.current, delta, 40, sensitivity.scroll);
      remainder.current = moved.remainder;
      if (moved.steps) onScroll(plane.fixed, moved.steps);
    };
    // React pose la molette en passif : il faut un écouteur natif pour bloquer le défilement de la page.
    panel.addEventListener('wheel', onWheel, { passive: false });
    return () => panel.removeEventListener('wheel', onWheel);
  }, [plane, onScroll, onView, sensitivity]);

  const placeLines = (event) => {
    // L'image est centrée dans son cadre sans être déformée (object-fit: contain).
    const box = canvasRef.current.getBoundingClientRect();
    const scale = Math.min(box.width / width, box.height / height);
    const x = (event.clientX - box.left - (box.width - width * scale) / 2) / scale;
    const y = (event.clientY - box.top - (box.height - height * scale) / 2) / scale;
    onPosition({ [plane.h.axis]: toIndex(volume, plane.h, x), [plane.v.axis]: toIndex(volume, plane.v, y) });
  };

  const onPointerDown = (event) => {
    if (event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const mode = event.button === 0 ? (event.shiftKey ? 'pan' : 'lines') : (event.shiftKey ? 'window' : 'zoom');
    drag.current = { mode, x: event.clientX, y: event.clientY };
    if (mode === 'lines') placeLines(event);
  };

  const onPointerMove = (event) => {
    if (!drag.current) return;
    const { mode, x, y } = drag.current;
    const deltaX = event.clientX - x;
    const deltaY = event.clientY - y;
    drag.current = { mode, x: event.clientX, y: event.clientY };
    if (mode === 'lines') placeLines(event);
    else if (mode === 'pan') onView(plane.key, previous => ({ ...previous, x: previous.x + deltaX * sensitivity.pan, y: previous.y + deltaY * sensitivity.pan }));
    else if (mode === 'zoom') onView(plane.key, previous => ({ ...previous, scale: Math.max(0.1, Math.min(5, previous.scale * Math.exp(-deltaY * 0.001 * sensitivity.zoom))) }));
    else onWindow(deltaX, -deltaY);
  };

  const release = () => { drag.current = null; };
  const number = plane.fixed === 2 ? volume.numbers[index] : index + 1;

  return (
    <div
      ref={panelRef}
      className={`${styles.viewer} ${styles.mprPlane} ${className}`}
      data-mpr-plane={plane.key}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={release}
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
        <canvas ref={canvasRef} className={styles.image} role="img" aria-label={`${plane.label}, coupe ${number}`} />
        {showLines && (
          <svg className={`${styles.image} ${styles.mprLines}`} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            {volume.planes.map((other, i) => {
              if (other.key === plane.key) return null;
              if (other.fixed === plane.h.axis) {
                const x = toOutput(volume, plane.h, position[other.fixed]);
                return <line key={other.key} x1={x} x2={x} y1={0} y2={height} stroke={COLORS[i]} />;
              }
              const y = toOutput(volume, plane.v, position[other.fixed]);
              return <line key={other.key} x1={0} x2={width} y1={y} y2={y} stroke={COLORS[i]} />;
            })}
          </svg>
        )}
      </div>
      <div className={styles.folderLabel}>
        <span className={styles.mprDot} style={{ background: COLORS[volume.planes.indexOf(plane)] }} />
        {plane.label} - {number}/{volume.size[plane.fixed]}
      </div>
      {plane.edges?.map((letter, i) => (
        <span key={letter} className={`${styles.mprEdge} ${styles[['edgeLeft', 'edgeRight', 'edgeTop', 'edgeBottom'][i]]}`}>{letter}</span>
      ))}
      {children}
    </div>
  );
}

const readRatio = (key) => {
  try {
    return Number(localStorage.getItem(key)) || 2;
  } catch {
    return 2;
  }
};

export default function MprViewer({ store, caseId, folder, urls, startWindow, sensitivity, nativeSize }) {
  const [loaded, setLoaded] = useState(0);
  const [slices, setSlices] = useState(null);
  const [error, setError] = useState('');
  const [position, setPosition] = useState(null);
  const [window, setWindow] = useState(startWindow);
  const [views, setViews] = useState({});
  const [showLines, setShowLines] = useState(true);
  const [reversed, setReversed] = useState(false);
  const ratioKey = `rifim.viewer.mpr.v1:${caseId}:${folder}`;
  const [ratio, setRatio] = useState(() => readRatio(ratioKey));
  const [, refresh] = useState(0);

  // Toutes les coupes doivent être du même type : des densités et des niveaux de gris ne se mélangent pas.
  const asImage = !urls.every(usesDensity);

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
      return { volume: buildVolume(slices, { ratio, reversed }) };
    } catch (reason) {
      return { problem: reason.message };
    }
  }, [slices, ratio, reversed]);

  useEffect(() => {
    if (volume) setPosition(previous => previous || volume.size.map(length => Math.floor(length / 2)));
  }, [volume]);

  // Le zoom du navigateur ou un changement d'écran modifie la taille d'un pixel.
  useEffect(() => {
    const update = () => refresh(count => count + 1);
    globalThis.addEventListener('resize', update);
    return () => globalThis.removeEventListener('resize', update);
  }, []);

  // Comme dans le viewer, « Ajuster » et « Taille réelle » repartent d'une image centrée et sans zoom.
  useEffect(() => setViews({}), [nativeSize]);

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
    setViews(previous => ({ ...previous, [key]: update(previous[key] || START_VIEW) }));
  }, []);

  const changeWindow = useCallback((deltaX, deltaY) => {
    setWindow(previous => adjustWindow(previous || volume.window, deltaX, deltaY, sensitivity.contrast));
  }, [volume, sensitivity.contrast]);

  useEffect(() => {
    if (!volume) return undefined;
    const onKeyDown = (event) => {
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      scroll(volume.planes[0].fixed, event.key === 'ArrowDown' ? 1 : -1);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [volume, scroll]);

  if (error || problem) return <div className={styles.mprMessage} role="alert"><p>{error || problem}</p></div>;
  if (!volume || !position) {
    return (
      <div className={styles.mprMessage} aria-live="polite">
        <p>Préparation du MPR… {loaded} / {urls.length} coupes</p>
        <progress aria-label="Chargement des coupes" max={urls.length} value={loaded} />
      </div>
    );
  }

  const gaps = volume.known && sliceGaps(volume);
  const isIrregular = gaps && gaps.largest > gaps.typical * 1.5;
  const isCoarse = gaps && gaps.typical > volume.pixel * 4;

  return (
    <div className={styles.mpr}>
      <div className={styles.mprPlanes}>
        {volume.planes.map((plane, i) => (
          <Plane
            key={plane.key}
            className={i === 0 ? styles.mprMain : ''}
            volume={volume}
            plane={plane}
            position={position}
            window={window || volume.window}
            view={views[plane.key] || START_VIEW}
            showLines={showLines}
            sensitivity={sensitivity}
            onPosition={move}
            onScroll={scroll}
            onView={changeView}
            onWindow={changeWindow}
          >
            {i === 0 && (
              <WindowControls window={window} onReset={() => setWindow(null)}
                onWindow={!asImage && isCtDensity(urls[0]) ? setWindow : undefined} />
            )}
          </Plane>
        ))}
      </div>
      <div className={styles.mprBar}>
        <button type="button" className={styles.settingsButton} aria-pressed={showLines} onClick={() => setShowLines(!showLines)}>
          <Crosshair size={16} aria-hidden="true" /> Repères
        </button>
        {volume.known ? (
          <span>
            Une coupe tous les {millimeters(gaps.typical)}
            {isIrregular && `, avec des écarts allant jusqu'à ${millimeters(gaps.largest)} : les recoupes y sont approximatives`}
            {!isIrregular && isCoarse && ' : les recoupes sont peu détaillées'}.
          </span>
        ) : (
          <>
            <label>
              Écart entre les coupes
              <input
                type="range"
                min="-1"
                max="4"
                step="0.05"
                value={Math.log2(ratio)}
                aria-valuetext={`${ratio.toFixed(1)} pixels`}
                onChange={(event) => {
                  const next = 2 ** Number(event.target.value);
                  setRatio(next);
                  try {
                    localStorage.setItem(ratioKey, String(next));
                  } catch { /* Le réglage reste valable jusqu'à la fermeture du MPR. */ }
                }}
              />
            </label>
            <button type="button" className={styles.settingsButton} onClick={() => setReversed(!reversed)}>
              <ArrowUpDown size={16} aria-hidden="true" /> Retourner
            </button>
            <span>Ces images n'indiquent pas leur écart : règle-le jusqu'à obtenir les bonnes proportions.</span>
          </>
        )}
      </div>
    </div>
  );
}
