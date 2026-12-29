import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown, CircleDashed, Contrast, Crosshair, MoveUpRight, PencilRuler, Pipette, Ruler, Scaling, Tangent, Trash2, TriangleRight, X
} from 'lucide-react';
import { TOOLS } from '../utils/marks';
import styles from './RadiologyViewer.module.css';

const ICONS = {
  distance: Ruler, angle: TriangleRight, cobb: Tangent, area: CircleDashed, density: Pipette, arrow: MoveUpRight, calibrate: Scaling
};
const ACQUISITIONS = [['axial', 'Axiales'], ['coronal', 'Coronales'], ['sagittal', 'Sagittales']];

function Option({ icon: Icon, children, ...rest }) {
  return <button type="button" className={styles.toolOption} {...rest}><Icon size={17} aria-hidden="true" /> {children}</button>;
}

// Petit menu de la barre du bas. « mpr » n'est donné que si le MPR est ouvert ; « mpr.layout », que si ses images sont des JPG.
export default function ViewerTools({ annotations, needsScale, negative, onNegative, mpr }) {
  const { tool, setTool, marks, clear } = annotations;
  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const dismiss = (event) => {
      if (!panelRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation(); // ferme le menu sans ranger l'outil
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  const names = Object.keys(TOOLS).filter(name => name !== 'calibrate' || needsScale);
  const TriggerIcon = ICONS[tool] || PencilRuler;

  return (
    <div className={styles.tools}>
      <button ref={triggerRef} type="button" className={styles.settingsButton} aria-expanded={open} aria-controls="viewer-tools"
        aria-pressed={Boolean(tool)} aria-label="Outils" title="Outils : mesurer, annoter…" onClick={() => setOpen(!open)}>
        <TriggerIcon size={16} aria-hidden="true" />
        <span className={styles.sizeLabel}>{tool ? TOOLS[tool].label : 'Outils'}</span>
      </button>
      {open && (
        <section ref={panelRef} id="viewer-tools" className={`${styles.sensitivityPanel} ${styles.toolsPanel}`} aria-label="Outils du viewer">
          <div className={styles.settingsHeading}>
            <strong>Mesurer et annoter</strong>
            <button type="button" className={styles.settingsClose} aria-label="Fermer les outils"
              onClick={() => { setOpen(false); triggerRef.current?.focus(); }}><X size={16} /></button>
          </div>
          <div className={styles.toolGrid}>
            {names.map(name => (
              <Option key={name} icon={ICONS[name]} aria-pressed={tool === name} title={TOOLS[name].help}
                onClick={() => { setTool(tool === name ? null : name); setOpen(false); }}>
                {TOOLS[name].label}
              </Option>
            ))}
            {marks.length > 0 && (
              <Option icon={Trash2} onClick={clear}>Tout effacer ({marks.length})</Option>
            )}
          </div>
          <strong className={styles.toolHeading}>Affichage</strong>
          <div className={styles.toolGrid}>
            <Option icon={Contrast} aria-pressed={negative} title="Échanger le noir et le blanc" onClick={() => onNegative(!negative)}>Négatif</Option>
            {mpr && (
              <Option icon={Crosshair} aria-pressed={mpr.showLines} aria-keyshortcuts="R" title="Afficher ou cacher les repères (touche R)" onClick={mpr.onToggleLines}>
                Repères (R)
              </Option>
            )}
            {mpr?.layout && (
              <Option icon={ArrowUpDown} aria-pressed={mpr.layout.reversed} title="Si les recoupes sont à l'envers"
                onClick={() => mpr.onLayout({ reversed: !mpr.layout.reversed })}>
                Retourner
              </Option>
            )}
          </div>
          {mpr?.layout && (
            <>
              <strong className={styles.toolHeading} id="viewer-acquisition">Ces images sont</strong>
              <div className={styles.toolChoice} role="group" aria-labelledby="viewer-acquisition">
                {ACQUISITIONS.map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={mpr.layout.acquisition === key} onClick={() => mpr.onLayout({ acquisition: key })}>{label}</button>
                ))}
              </div>
              <p>Un JPG ne dit pas son plan. Corrige-le ici si A, C et S n'affichent pas le bon.</p>
            </>
          )}
        </section>
      )}
    </div>
  );
}

// Rappel du geste à faire, au-dessus des images. En plein écran, Échap quitte le plein écran : il faut donc aussi un bouton.
export function ToolHint({ annotations: { tool, setTool }, inMpr }) {
  if (!tool) return null;
  return (
    <div className={`${styles.toolHint} ${inMpr ? styles.toolHintMpr : ''}`} role="status">
      <span><strong>{TOOLS[tool].label}</strong> : {TOOLS[tool].help.charAt(0).toLowerCase() + TOOLS[tool].help.slice(1)}</span>
      <button type="button" className={styles.contrastReset} title="Ranger l'outil (Échap)" onClick={() => setTool(null)}>Annuler</button>
    </div>
  );
}
