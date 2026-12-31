import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, RotateCcw, X } from 'lucide-react';
import axios from '../utils/axiosConfig';
import { viewerPath } from './CaseNav';
import styles from './RadiologyViewer.module.css';

export const RESULTS = [
  { value: 'found', label: 'Trouvé', icon: Check },
  { value: 'review', label: 'À revoir', icon: RotateCcw },
];

const day = (value) => new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

// « Se tester » : on écrit ce qu'on voit, on découvre la réponse, puis on dit si on avait trouvé.
export default function AnswerPanel({ caseDoc, next, hidden, focus, onClose }) {
  const answer = (caseDoc.answer || '').trim();
  const [text, setText] = useState('');
  const [revealed, setRevealed] = useState(!answer);
  const [attempt, setAttempt] = useState(caseDoc.attempt || null);
  const [marked, setMarked] = useState(null); // le choix fait maintenant, à ne pas confondre avec celui de la dernière fois
  const [error, setError] = useState('');

  const mark = async (result) => {
    const before = [attempt, marked];
    const value = marked === result ? null : result;
    setMarked(value);
    setAttempt(value && { result: value, updatedAt: new Date().toISOString() });
    setError('');
    try {
      await axios.put(`/cases/${caseDoc._id}/attempt`, { result: value, answer: text.trim() });
    } catch (err) {
      console.error('Résultat non enregistré :', err);
      setAttempt(before[0]);
      setMarked(before[1]);
      setError("Ton résultat n'a pas pu être enregistré. Réessaie.");
    }
  };

  const last = !marked && attempt && RESULTS.find(({ value }) => value === attempt.result);

  return (
    <section className={styles.responseBox} hidden={hidden} aria-label="Réponse du cas">
      <header>
        <strong>{revealed ? 'Réponse' : "Qu'est-ce que tu vois ?"}</strong>
        <button type="button" className={styles.closeButton} aria-label="Fermer la réponse" title="Fermer" onClick={onClose}><X size={18} /></button>
      </header>

      {!revealed ? (
        <form onSubmit={(event) => { event.preventDefault(); setRevealed(true); }}>
          <textarea aria-label="Ta réponse" placeholder="Écris ta réponse, si tu veux." rows={3} maxLength={2000} autoFocus={focus} value={text}
            onChange={(event) => setText(event.target.value)} />
          <button type="submit" className={styles.mainAction}>Voir la réponse</button>
        </form>
      ) : (
        <>
          {answer ? <p className={styles.responseText}>{answer}</p> : (
            <p className={styles.muted}>
              Ce cas n'a pas encore de réponse.{' '}
              {caseDoc.isMine && <Link to={`/cases-list?modifier=${caseDoc._id}`}>Ajouter la réponse</Link>}
            </p>
          )}
          {text.trim() && <p className={styles.yourAnswer}><span>Tu avais écrit</span>{text.trim()}</p>}
          {answer && (
            <div className={styles.results} role="group" aria-label="Ton résultat">
              {RESULTS.map(({ value, label, icon: Icon }) => (
                <button key={value} type="button" data-result={value} aria-pressed={marked === value} onClick={() => mark(value)}>
                  <Icon size={16} aria-hidden="true" />{label}
                </button>
              ))}
            </div>
          )}
          {marked && next && <Link className={styles.nextCase} to={viewerPath(next)} replace>Cas suivant <ChevronRight size={16} aria-hidden="true" /></Link>}
        </>
      )}
      {last && <p className={styles.muted}>La dernière fois, le {day(attempt.updatedAt)} : {last.label.toLowerCase()}.</p>}
      {error && <p className={styles.panelError} role="alert">{error}</p>}
    </section>
  );
}
