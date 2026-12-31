import { useRef } from 'react';

const DELAY = 500; // entre deux clics, en millisecondes
const REACH = 12; // entre deux clics, en pixels d'écran
const TREMBLE = 5; // au-delà, bouton enfoncé, la souris a glissé

// Double-clic compté ici plutôt que par le navigateur : quand on enchaîne les clics, il compte 3, 4, 5…
// et ne signale plus aucun double-clic avant une pause. Ici, chaque paire de clics compte.
// Ni deux glissements rapides, ni un clic sur un bouton ou une mesure, ni celui d'un outil (isTaken) n'en font partie.
export default function useDoubleClick(onDoubleClick, isTaken) {
  const press = useRef(null);
  const last = useRef(null);
  const far = (a, b, reach) => Math.hypot(a.x - b.x, a.y - b.y) > reach;

  return (name) => ({
    onPointerDownCapture: (event) => {
      if (event.button !== 0) return;
      const counts = !event.shiftKey && !isTaken && !event.target.closest('button, select, input, [data-mark]');
      press.current = counts ? { name, x: event.clientX, y: event.clientY } : null;
      if (!counts) last.current = null;
    },
    onPointerMoveCapture: (event) => {
      if (!press.current || !event.buttons || !far(press.current, { x: event.clientX, y: event.clientY }, TREMBLE)) return;
      press.current = null;
      last.current = null;
    },
    onPointerUpCapture: (event) => {
      if (event.button !== 0 || !press.current) return;
      const click = { ...press.current, at: event.timeStamp };
      const first = last.current;
      press.current = null;
      const isSecond = first && first.name === name && click.at - first.at <= DELAY && !far(click, first, REACH);
      last.current = isSecond ? null : click;
      if (isSecond) onDoubleClick(name);
    }
  });
}
