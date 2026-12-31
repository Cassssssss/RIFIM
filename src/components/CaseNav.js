import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { caseName } from '../utils/caseList';
import styles from './RadiologyViewer.module.css';

export const viewerPath = (id) => `/radiology-viewer/${id}`;

// `replace` : le bouton « retour » du navigateur ramène à la liste, pas à chaque cas parcouru.
function Step({ to, label, children }) {
  if (!to) return <span className={styles.caseStep} aria-hidden="true">{children}</span>;
  return <Link className={styles.caseStep} to={viewerPath(to)} replace aria-label={label} title={label}>{children}</Link>;
}

// En haut des séries : la liste d'où l'on vient, le numéro du cas, le précédent et le suivant.
export default function CaseNav({ caseDoc, sequence }) {
  const { from, label, position, total, previous, next } = sequence;
  return (
    <nav className={styles.caseNav} aria-label="Navigation entre les cas">
      <Link className={styles.caseBack} to={from} state={{ keep: caseDoc._id }}><ChevronLeft size={15} aria-hidden="true" />{label}</Link>
      <strong>{caseName(caseDoc)}</strong>
      {total > 1 && (
        <div>
          <Step to={previous} label="Cas précédent (touche P)"><ChevronLeft size={18} /></Step>
          <span aria-label={`Cas ${position + 1} sur ${total} dans la liste`}>{position + 1}/{total}</span>
          <Step to={next} label="Cas suivant (touche N)"><ChevronRight size={18} /></Step>
        </div>
      )}
    </nav>
  );
}
