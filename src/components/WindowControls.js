import React from 'react';
import { describeWindow, presetOf, WINDOWS } from '../utils/windowing';
import styles from './RadiologyViewer.module.css';

// Sans cela, un clic sur un réglage ferait aussi défiler les coupes.
const isolate = {
  onMouseDown: (event) => event.stopPropagation(),
  onPointerDown: (event) => event.stopPropagation(),
  onTouchStart: (event) => event.stopPropagation()
};

// Fenêtres de scanner : os, poumon, parties molles…
function PresetSelect({ window, onChange }) {
  const value = presetOf(window);
  return (
    <select
      {...isolate}
      className={styles.presetSelect}
      aria-label="Fenêtrage"
      title="Changer le fenêtrage"
      value={value}
      onChange={(event) => {
        const { center, width } = WINDOWS[event.target.value];
        onChange(width ? { center, width } : null);
        event.currentTarget.blur(); // rend les flèches du clavier au défilement
      }}
    >
      {Object.entries(WINDOWS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
      {value === 'custom' && <option value="custom" disabled>Réglage manuel</option>}
    </select>
  );
}

// Visible seulement quand l'image n'a plus son contraste d'origine.
function ContrastBadge({ window, contrast = 100, brightness = 100, onReset }) {
  if (!window && contrast === 100 && brightness === 100) return null;
  return (
    <div className={styles.contrastBadge}>
      <span>{window ? describeWindow(window) : <>Contraste {contrast}&nbsp;% · Luminosité {brightness}&nbsp;%</>}</span>
      <button
        {...isolate}
        type="button"
        className={styles.contrastReset}
        title={window ? "Remettre le fenêtrage d'origine" : "Remettre le contraste et la luminosité d'origine"}
        onClick={onReset}
      >
        Réinitialiser
      </button>
    </div>
  );
}

// Bas de chaque vue. « onWindow » n'est donné que pour un scanner, seul à avoir des fenêtres standard.
export default function WindowControls({ window, contrast, brightness, onWindow, onReset }) {
  return (
    <div className={styles.windowControls}>
      {onWindow && <PresetSelect window={window} onChange={onWindow} />}
      <ContrastBadge window={window} contrast={contrast} brightness={brightness} onReset={onReset} />
    </div>
  );
}
