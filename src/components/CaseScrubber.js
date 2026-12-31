// Aperçu d'un cas : l'image reste fixe tant qu'on n'y touche pas. Comme dans le
// viewer, on défile en maintenant le clic gauche et en glissant vers le haut ou le
// bas ; au doigt, de gauche à droite (de haut en bas, c'est la page qui défile).
// Les flèches du clavier avancent d'une coupe.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { caseImage } from './CaseSheet';

const Box = styled.div`
  position: relative;
  height: 100%;
  min-height: 300px;
  overflow: hidden;
  background: ${({ theme }) => theme.film};
  color: #fff;
  touch-action: pan-y;
  &:focus-visible { outline-offset: -3px; }
  > .missing { position: absolute; inset: 0 0 90px; display: grid; place-items: center; color: #c3c9cf; }
  > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; user-select: none; -webkit-user-drag: none; }
`;

const Legend = styled.div`
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 12px 24px;
  align-items: flex-end;
  justify-content: space-between;
  padding: 90px 28px 26px;
  background: linear-gradient(transparent, rgba(0, 0, 0, 0.82));
  pointer-events: none;
  h2 { color: #fff; font-size: 1.75rem; }
  p { color: #c3c9cf; font-variant-numeric: tabular-nums; }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 20px;
    border-radius: ${({ theme }) => theme.radii.button};
    background: #fff;
    color: #000;
    font-weight: 600;
    text-decoration: none;
    pointer-events: auto;
    &:hover { background: #e4e8ec; }
  }
  @media (max-width: 900px) { padding: 70px 16px 16px; }
`;

// La plus longue série du cas, ou l'image principale à défaut.
export function stackOf(cas) {
  const series = Object.values(cas?.images || {}).filter(Array.isArray);
  const longest = series.reduce((best, list) => (list.length > best.length ? list : best), []);
  const urls = longest.map((image) => (typeof image === 'string' ? image : image?.url || image?.src)).filter(Boolean);
  if (urls.length) return urls;
  const single = cas && caseImage(cas);
  return single ? [single] : [];
}

export default function CaseScrubber({ cas, title, to }) {
  const stack = useMemo(() => stackOf(cas), [cas]);
  const middle = Math.floor(stack.length / 2);
  const [index, setIndex] = useState(middle);
  const [shown, setShown] = useState(middle);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(null); // la coupe qui ne se charge pas
  const images = useRef({});
  const drag = useRef(null);
  const moves = stack.length > 1;

  useEffect(() => { images.current = {}; setIndex(middle); setShown(middle); setReady(false); setBroken(null); }, [stack, middle]);

  // Les autres coupes ne sont chargées que si on s'en sert.
  useEffect(() => {
    if (!ready || !moves) return undefined;
    let current = true;
    const order = stack.map((_, i) => i).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
    const next = () => {
      const i = order.shift();
      if (i === undefined || !current) return;
      const image = new Image();
      image.onload = () => { images.current[i] = true; if (current) { setIndex((v) => { if (v === i) setShown(i); return v; }); next(); } };
      image.onerror = next;
      image.src = stack[i];
    };
    for (let lane = 0; lane < 4; lane += 1) next();
    return () => { current = false; };
  }, [ready, moves, stack, middle]);

  const go = (i) => {
    const target = Math.max(0, Math.min(stack.length - 1, i));
    setReady(true);
    setIndex(target);
    if (images.current[target]) setShown(target);
  };
  const startDrag = (e) => {
    if (!moves || e.button !== 0 || e.target.closest('a')) return;
    const touch = e.pointerType === 'touch';
    const { width, height } = e.currentTarget.getBoundingClientRect();
    const step = Math.max(4, Math.min(16, (touch ? width : height) / stack.length));
    drag.current = { id: e.pointerId, touch, from: touch ? e.clientX : e.clientY, index, step };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const moveDrag = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const steps = Math.trunc(((d.touch ? e.clientX : e.clientY) - d.from) / d.step);
    if (d.index + steps !== index) go(d.index + steps);
  };
  const endDrag = () => { drag.current = null; };
  const onKeyDown = (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!step || !moves || e.target !== e.currentTarget) return;
    e.preventDefault();
    go(index + step);
  };

  return (
    <Box
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={onKeyDown}
      tabIndex={moves ? 0 : undefined}
      role="group"
      aria-label={`${title}, aperçu des images`}
    >
      {broken === shown
        ? <span className="missing">Image indisponible</span>
        : <img src={stack[shown]} alt="" draggable="false" onError={() => setBroken(shown)} />}
      <Legend>
        <span>
          <h2>{title}</h2>
          <p>{moves ? `Coupe ${index + 1} sur ${stack.length}` : 'Une seule image'}</p>
        </span>
        <Link to={to}>Reprendre le cas</Link>
      </Legend>
    </Box>
  );
}
