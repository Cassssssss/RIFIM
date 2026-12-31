import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { describeMark, distance, TOOLS } from '../utils/marks';
import { endGesture, startGesture, TOOL_CURSORS } from './ViewerCursors';
import styles from './RadiologyViewer.module.css';

const CLICK_DISTANCE = 4; // en pixels d'écran : en dessous, on a cliqué sans glisser
const LABEL_WIDTH = 150; // place à garder pour ne pas couper une étiquette au bord de la vue
const AREA_LABEL_WIDTH = 230;
const LEAVE_DISTANCE = 14; // au-delà, la souris a quitté le point qu'elle vient de poser
const clamp = (value) => Math.max(0, Math.min(1, value));

// Cadre de l'image dans sa vue, avant zoom et déplacement.
const useFrame = (elementRef) => {
  const [frame, setFrame] = useState(null);
  useLayoutEffect(() => {
    const element = elementRef.current;
    const panel = element.offsetParent || element.parentElement;
    const update = () => {
      const next = {
        x: element.offsetLeft + element.offsetWidth / 2,
        y: element.offsetTop + element.offsetHeight / 2,
        width: element.offsetWidth,
        height: element.offsetHeight,
        panelWidth: panel.clientWidth,
        panelHeight: panel.clientHeight
      };
      setFrame(previous => (previous && Object.keys(next).every(key => previous[key] === next[key]) ? previous : next));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [elementRef]);
  return frame;
};

const Line = ({ from, to, ...rest }) => <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} {...rest} />;

const towards = (from, to, length) => {
  const total = distance(from, to) || 1;
  return [from[0] + (to[0] - from[0]) / total * length, from[1] + (to[1] - from[1]) / total * length];
};

// Dessin d'une marque, en pixels d'écran : les traits gardent la même épaisseur quel que soit le zoom.
function Drawing({ tool, points, ...rest }) {
  const [a, b, c, d] = points;
  if (tool === 'density') {
    return <path d={`M${a[0] - 7} ${a[1]}h14M${a[0]} ${a[1] - 7}v14`} {...rest} />;
  }
  if (!b) return null;
  if (tool === 'area') {
    return <ellipse cx={(a[0] + b[0]) / 2} cy={(a[1] + b[1]) / 2} rx={Math.abs(b[0] - a[0]) / 2} ry={Math.abs(b[1] - a[1]) / 2} {...rest} />;
  }
  if (tool === 'arrow') {
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const wing = (side) => `${b[0] - 13 * Math.cos(angle + side)} ${b[1] - 13 * Math.sin(angle + side)}`;
    return <path d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}M${wing(0.45)}L${b[0]} ${b[1]}L${wing(-0.45)}`} {...rest} />;
  }
  if (tool === 'angle' && c) {
    const radius = Math.min(20, distance(a, b) / 2, distance(b, c) / 2);
    const [start, end] = [towards(b, a, radius), towards(b, c, radius)];
    const sweep = (a[0] - b[0]) * (c[1] - b[1]) - (a[1] - b[1]) * (c[0] - b[0]) > 0 ? 1 : 0;
    return <path d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}L${c[0]} ${c[1]}M${start[0]} ${start[1]}A${radius} ${radius} 0 0 ${sweep} ${end[0]} ${end[1]}`} {...rest} />;
  }
  return (
    <>
      <Line from={a} to={b} {...rest} />
      {tool === 'cobb' && c && d && <Line from={c} to={d} {...rest} />}
    </>
  );
}

// Où écrire la valeur : à côté du dernier point (ou de la queue d'une flèche), du côté opposé au trait.
const labelPlace = (tool, points, { panelWidth, panelHeight }) => {
  let [anchor, other] = [points[points.length - 1], points[points.length - 2]];
  if (tool === 'arrow') [anchor, other] = points;
  if (tool === 'area') {
    // À droite de la zone, ou à gauche s'il n'y a pas la place : jamais dessus.
    const [left, right] = [points[0][0], points[1][0]].sort((x, y) => x - y);
    const isRight = right < panelWidth - AREA_LABEL_WIDTH || left < AREA_LABEL_WIDTH;
    anchor = [isRight ? right : left, (points[0][1] + points[1][1]) / 2];
    other = [isRight ? -Infinity : Infinity, 0];
  }
  if (tool === 'angle' && points.length === 3) [anchor, other] = [points[1], [(points[0][0] + points[2][0]) / 2, 0]];
  const toLeft = (tool !== 'area' && anchor[0] > panelWidth - LABEL_WIDTH) || (other && other[0] > anchor[0] && anchor[0] > LABEL_WIDTH);
  const margin = tool === 'area' ? 34 : 16;
  const isVisible = anchor[1] >= 0 && anchor[1] <= panelHeight;
  const top = isVisible ? Math.max(margin, Math.min(panelHeight - margin, anchor[1])) : anchor[1];
  return { left: anchor[0] + (toLeft ? -12 : 12), top, transform: `translate(${toLeft ? '-100%' : '0'}, -50%)` };
};

// Petit champ sur l'image. Entrée ou un clic ailleurs valide, Échap annule.
function LabelInput({ onDone, ...rest }) {
  const cancelled = useRef(false);
  const inputRef = useRef(null);
  useEffect(() => {
    const input = inputRef.current;
    input.focus();
    // Les images gardent le clic pour elles : sans cela, défiler laisserait le champ ouvert ou perdrait le texte.
    const validate = (event) => {
      const scrolls = event.type === 'wheel' ? !event.ctrlKey && !event.metaKey : event.button === 0 && !event.shiftKey;
      if (scrolls && event.target !== input) input.blur();
    };
    document.addEventListener('pointerdown', validate, true);
    document.addEventListener('wheel', validate, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointerdown', validate, true);
      document.removeEventListener('wheel', validate, true);
    };
  }, []);
  return (
    <input
      ref={inputRef}
      className={styles.markInput}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        cancelled.current = event.key === 'Escape';
        event.currentTarget.blur();
      }}
      onBlur={(event) => onDone(cancelled.current ? null : event.currentTarget.value.trim())}
      {...rest}
    />
  );
}

// Couche posée sur une image : elle dessine ses marques et, quand un outil est choisi, en trace une nouvelle au clic gauche.
// L'outil ne sert qu'une fois : le clic gauche reprend ensuite le défilement.
// Les autres gestes (molette, clic droit, Shift + clic) la traversent et gardent leur effet habituel.
// view = zoom et déplacement de l'image ; toImage et fromImage convertissent un point du volume en fraction de l'image, et inversement.
export default function MarksLayer({ elementRef, image, view, slice, marks, toImage, fromImage, annotations, canCalibrate }) {
  const { tool, setTool, add, change, remove, calibrate } = annotations;
  const layerRef = useRef(null);
  const press = useRef(null); // bouton enfoncé pendant un tracé
  const grip = useRef(null); // marque en train d'être corrigée
  const [draft, setDraft] = useState(null); // points du tracé en cours ; le dernier suit la souris
  const [asking, setAsking] = useState(null); // texte d'une flèche ou longueur d'étalonnage à écrire
  const [fresh, setFresh] = useState(null); // endroit où la souris vient de finir un tracé
  const frame = useFrame(elementRef);
  const { folder, fixed, index } = slice;
  const blocked = tool === 'calibrate' && !canCalibrate;

  // Une marque appartient à une coupe : changer de coupe ou d'outil abandonne le tracé en cours.
  useEffect(() => {
    setDraft(null);
    press.current = null;
  }, [tool, folder, fixed, index]);
  useEffect(() => {
    setAsking(null);
    if (grip.current) endGesture();
    grip.current = null;
  }, [folder, fixed, index]);

  // La souris est encore sur le dernier point : tant qu'elle ne l'a pas quitté, le clic gauche défile au lieu de le saisir.
  useEffect(() => {
    if (!fresh) return undefined;
    const onMove = (event) => {
      if (!event.buttons && Math.hypot(event.clientX - fresh.x, event.clientY - fresh.y) > LEAVE_DISTANCE) setFresh(null);
    };
    document.addEventListener('pointermove', onMove, true);
    return () => document.removeEventListener('pointermove', onMove, true);
  }, [fresh]);

  useEffect(() => {
    if (!draft) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation(); // le premier Échap abandonne le tracé, le second range l'outil
      setDraft(null);
      press.current = null;
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [draft]);

  if (!frame || !image.width) return <div ref={layerRef} className={styles.marks} />;

  const fit = Math.min(frame.width / image.width, frame.height / image.height) || 1;
  const toScreen = ([u, v]) => [
    frame.x + view.scale * ((u - 0.5) * image.width * fit + view.x),
    frame.y + view.scale * ((v - 0.5) * image.height * fit + view.y)
  ];
  const pointer = (event) => {
    const box = layerRef.current.getBoundingClientRect();
    return [
      clamp(((event.clientX - box.left - frame.x) / view.scale - view.x) / (image.width * fit) + 0.5),
      clamp(((event.clientY - box.top - frame.y) / view.scale - view.y) / (image.height * fit) + 0.5)
    ];
  };
  const inPixels = (points) => points.map(([u, v]) => [u * image.width, v * image.height]);

  const finish = (points, event) => {
    setDraft(null);
    press.current = null;
    setTool(null);
    setFresh({ x: event.clientX, y: event.clientY });
    if (tool === 'calibrate') {
      setAsking({ points });
      return;
    }
    const id = add({ tool, folder, fixed, index, points: points.map(fromImage) });
    if (tool === 'arrow') setAsking({ id });
  };

  // Le point qui suivait la souris est posé ; il en faut peut-être un autre.
  const place = (points, event) => {
    if (points.length === TOOLS[tool].points) finish(points, event);
    else setDraft([...points, points[points.length - 1]]);
  };

  const onPointerDown = (event) => {
    if (event.button !== 0 || event.shiftKey) return;
    if (event.target.closest('button, input')) {
      event.stopPropagation();
      return;
    }
    const gripped = event.target.closest('[data-mark]')?.dataset;
    if (!gripped && !tool) return;
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const at = pointer(event);
    if (gripped) {
      grip.current = { id: gripped.mark, point: gripped.point, last: at };
      startGesture('pan');
      return;
    }
    if (blocked) return;
    const starts = !draft || (tool === 'cobb' && draft.length === 3); // premier point d'une ligne : la suite se glisse ou se clique
    press.current = { starts, x: event.clientX, y: event.clientY };
    if (starts) place([...(draft || []).slice(0, -1), at], event);
    else setDraft([...draft.slice(0, -1), at]);
  };

  const release = (event) => {
    if (grip.current) endGesture();
    grip.current = null;
    if (!press.current || !draft) return;
    const { starts, x, y } = press.current;
    press.current = null;
    if (starts && Math.hypot(event.clientX - x, event.clientY - y) <= CLICK_DISTANCE) return; // simple clic : le point suivant se clique aussi
    const points = [...draft.slice(0, -1), pointer(event)];
    const [last, previous] = [points[points.length - 1], points[points.length - 2]].map(toScreen);
    if (distance(last, previous) > CLICK_DISTANCE) place(points, event);
  };

  const onPointerMove = (event) => {
    if (grip.current || draft) event.stopPropagation(); // les repères du MPR ne réagissent pas pendant un tracé
    // Un clic relâché hors de la page n'est pas toujours signalé : sans bouton enfoncé, le geste est fini.
    if (!event.buttons && (grip.current || press.current)) {
      release(event);
      return;
    }
    const at = pointer(event);
    if (grip.current) {
      const { id, point, last } = grip.current;
      const mark = marks.find(other => other.id === id);
      if (!mark) return;
      const points = mark.points.map(toImage);
      let moved;
      if (point === 'all') {
        // Toute la marque se déplace, sans sortir de l'image ni se déformer.
        const [du, dv] = [0, 1].map((axis) => {
          const along = points.map(value => value[axis]);
          return Math.max(-Math.min(...along), Math.min(1 - Math.max(...along), at[axis] - last[axis]));
        });
        moved = points.map(([u, v]) => [u + du, v + dv]);
      } else {
        moved = points.map((value, i) => (i === Number(point) ? at : value));
      }
      grip.current.last = at;
      change(id, { points: moved.map(fromImage) });
    } else if (draft) {
      setDraft([...draft.slice(0, -1), at]);
    }
  };

  const shown = [
    ...marks.map(mark => ({ ...mark, uv: mark.points.map(toImage) })),
    ...(draft ? [{ id: 'draft', tool, uv: draft }] : []),
    ...(asking?.points ? [{ id: 'calibrate', tool: 'calibrate', uv: asking.points }] : [])
  ].map(mark => ({ ...mark, points: mark.uv.map(toScreen) }));
  const isSaved = (mark) => mark.id !== 'draft' && mark.id !== 'calibrate';
  const isEditable = (mark) => isSaved(mark) && !tool && !fresh;

  return (
    <div
      ref={layerRef}
      className={`${styles.marks} ${tool ? styles.marksActive : ''}`}
      style={tool ? { cursor: blocked ? 'not-allowed' : TOOL_CURSORS[tool] } : undefined}
      title={blocked ? "L'échelle se règle sur les images d'origine d'une séquence en JPG" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={() => { if (grip.current) endGesture(); press.current = null; grip.current = null; setDraft(null); }}
      onMouseDown={(event) => {
        // Même règle pour la visionneuse, qui écoute la souris et non le pointeur.
        if (event.button === 0 && !event.shiftKey && (tool || event.target.closest('[data-mark], button, input'))) event.stopPropagation();
      }}
    >
      <svg className={styles.marksDrawing} aria-hidden="true">
        {shown.map((mark) => (
          <g key={mark.id}>
            <g className={styles.markHalo}><Drawing tool={mark.tool} points={mark.points} /></g>
            <g className={styles.markLine}><Drawing tool={mark.tool} points={mark.points} /></g>
            {isEditable(mark) && (
              <g className={styles.markBody}><Drawing tool={mark.tool} points={mark.points} data-mark={mark.id} data-point="all" /></g>
            )}
            {mark.points.map(([x, y], i) => (mark.tool === 'density' && !isSaved(mark) ? null : (
              // eslint-disable-next-line react/no-array-index-key
              <g key={i} className={styles.markPoint}>
                {mark.tool !== 'density' && !(mark.tool === 'arrow' && i === 1) && <circle cx={x} cy={y} r="3.5" />}
                {isEditable(mark) && <circle cx={x} cy={y} r="10" data-mark={mark.id} data-point={i} />}
              </g>
            )))}
          </g>
        ))}
      </svg>
      {shown.map((mark) => {
        const lines = describeMark(mark.tool, mark.uv, image);
        const writes = asking?.id === mark.id;
        const calibrates = mark.id === 'calibrate';
        if (!isSaved(mark) && !calibrates && !lines.length) return null;
        return (
          <div key={mark.id} className={styles.markLabel} style={labelPlace(mark.tool, mark.points, frame)}>
            {writes && (
              <LabelInput aria-label="Texte de la flèche" placeholder="Texte (facultatif)" defaultValue={mark.text} maxLength={60}
                onDone={(text) => { setAsking(null); if (text !== null) change(mark.id, { text }); }} />
            )}
            {calibrates && (
              <>
                <LabelInput aria-label="Longueur réelle en millimètres" placeholder="Longueur" inputMode="decimal"
                  onDone={(text) => {
                    const mm = Number(text?.replace(',', '.'));
                    setAsking(null);
                    if (mm > 0 && Number.isFinite(mm)) calibrate(folder, mm / distance(...inPixels(mark.uv)));
                  }} />
                mm
              </>
            )}
            {mark.tool === 'arrow' && !writes && mark.text && (
              <button type="button" className={styles.markText} title="Modifier le texte" onClick={() => setAsking({ id: mark.id })}>{mark.text}</button>
            )}
            {lines.length > 0 && <span>{lines.map(line => <span key={line}>{line}</span>)}</span>}
            {isSaved(mark) && !writes && (
              <button type="button" className={styles.markRemove} aria-label={`Effacer : ${mark.text || lines[0] || TOOLS[mark.tool].label}`} title="Effacer"
                onClick={() => remove(mark.id)}><X size={13} aria-hidden="true" /></button>
            )}
          </div>
        );
      })}
    </div>
  );
}
