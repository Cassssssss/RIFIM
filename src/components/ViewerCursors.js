// Curseurs du viewer : pendant un geste, la souris montre ce qu'elle fait (main, loupe, contraste…).
// Le geste en cours est écrit sur <html>, pour que le curseur tienne même si la souris passe sur un bouton.
import { useEffect } from 'react';
import { createGlobalStyle } from 'styled-components';

// Tracés de lucide, les mêmes que dans la barre d'outils.
const path = (d) => `<path d="${d}"/>`;
const ICONS = {
  hand: path('M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2') + path('M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2') + path('M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8')
    + path('M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15'),
  grab: path('M18 11.5V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v1.4') + path('M14 10V8a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2') + path('M10 9.9V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v5')
    + path('M6 14a2 2 0 0 0-2-2a2 2 0 0 0-2 2') + path('M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8 2 2 0 1 1 4 0'),
  zoom: '<circle cx="11" cy="11" r="8"/>' + path('m21 21-4.3-4.3'),
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 17a5 5 0 0 0 0-10z" fill="#fff"/>',
  slices: path('m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z')
    + path('m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65') + path('m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65')
};

// Trait blanc cerné de noir : lisible sur l'air comme sur l'os.
const outlined = (shape, transform, width) => `<g transform="${transform}">`
  + `<g stroke="#000" stroke-opacity=".85" stroke-width="${width + 2.6}">${shape.replace(/ fill="#fff"/g, '')}</g><g stroke="#fff" stroke-width="${width}">${shape}</g></g>`;
const cursor = (content, x, y, fallback) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round">${content}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fallback}`;
};
const whole = (icon, x, y, fallback) => cursor(outlined(icon, 'translate(4 4)', 2), x, y, fallback);
// Les gestes qui visent un endroit précis gardent leur pointe, avec l'icône à côté : elle ne cache pas la lésion.
const badge = (icon) => outlined(icon, 'translate(15 15) scale(.66)', 2.5);
const ARROW = '<path d="M3 3v14.2l3.5-3.1 2.4 5.3 2.7-1.2-2.4-5.2h4.7z" fill="#000" stroke="#fff" stroke-width="1.3"/>';
const CROSS = outlined(path('M10 2v6M10 12v6M2 10h6M12 10h6'), 'translate(0 0)', 1.4);

export const CURSORS = {
  hand: whole(ICONS.hand, 16, 16, 'grab'),
  pan: whole(ICONS.grab, 16, 18, 'grabbing'),
  zoom: whole(ICONS.zoom, 15, 15, 'zoom-in'),
  window: whole(ICONS.contrast, 16, 16, 'ns-resize'),
  scroll: cursor(ARROW + badge(ICONS.slices), 3, 3, 'default')
};

const tool = (icon) => cursor(CROSS + badge(icon), 10, 10, 'crosshair');
export const TOOL_CURSORS = {
  distance: tool(path('M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z') + path('m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2')),
  angle: tool(path('M22 18a2 2 0 0 1-2 2H3c-1.1 0-1.3-.6-.4-1.3L20.4 4.3c.9-.7 1.6-.4 1.6.7Z')),
  cobb: tool(path('M3 9 21 3M3 15l18 6')),
  area: tool('<ellipse cx="12" cy="12" rx="10" ry="7.5"/>'),
  density: tool(path('m2 22 1-1h3l9-9M3 21v-3l9-9') + path('m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z')),
  arrow: tool(path('M13 5h6v6M19 5 5 19')),
  calibrate: tool(path('M2 12h20M2 7v10M22 7v10M8.7 9.5v5M15.3 9.5v5'))
};

const Styles = createGlobalStyle`
  :root { --cursor-hand: ${CURSORS.hand}; --cursor-grab: ${CURSORS.pan}; }
  html[data-pan-ready]:not([data-gesture]) :is([data-viewer-side], [data-mpr-plane]),
  html[data-pan-ready]:not([data-gesture]) :is([data-viewer-side], [data-mpr-plane]) :not(button, button *, input) { cursor: ${CURSORS.hand} !important; }
  ${['pan', 'zoom', 'window', 'scroll'].map((name) => `html[data-gesture='${name}'] * { cursor: ${CURSORS[name]} !important; }`).join('\n')}
`;

const WHEEL_DURATION = 450; // la molette ne dit pas quand elle s'arrête
let held = false; // un bouton est enfoncé
let timer;
const show = (name) => {
  clearTimeout(timer);
  const { dataset } = document.documentElement;
  if (name === dataset.gesture) return;
  if (name) dataset.gesture = name;
  else delete dataset.gesture;
};

export const startGesture = (name) => { held = true; show(name); };
export const endGesture = () => { held = false; show(null); };
// Un cran de molette : le curseur revient seul à la normale.
export const flashGesture = (name) => {
  if (held) return;
  show(name);
  timer = setTimeout(endGesture, WHEEL_DURATION);
};

// Shift enfoncé, la main s'ouvre : l'image est prête à être déplacée.
export default function ViewerCursors() {
  useEffect(() => {
    const { dataset } = document.documentElement;
    const ready = (isReady) => {
      if (isReady === ('panReady' in dataset)) return;
      if (isReady) dataset.panReady = '';
      else delete dataset.panReady;
    };
    const follow = (event) => ready(event.shiftKey && !event.target.closest?.('input, textarea, select'));
    const stop = () => { ready(false); endGesture(); };
    const events = ['keydown', 'keyup', 'pointermove'];
    events.forEach((name) => document.addEventListener(name, follow, true));
    window.addEventListener('blur', stop);
    return () => {
      events.forEach((name) => document.removeEventListener(name, follow, true));
      window.removeEventListener('blur', stop);
      stop();
    };
  }, []);
  return <Styles />;
}
