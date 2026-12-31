// Fenêtre « Modifier » d'un cas, ouverte depuis « Mes cas ».
import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import axios from '../utils/axiosConfig';
import useUnsaved from '../utils/unsaved';
import { caseName } from '../utils/caseList';
import { ask, say } from './shared/Dialogs';
import DifficultyRating from './shared/DifficultyRating';
import TagEditor from './shared/TagEditor';
import { dialog, field, overlay } from './shared/designSystem';
import { Actions, PrimaryButton, QuietButton, TextLink } from './shared/Page';

const Overlay = styled.div`${overlay}`;

const Box = styled.div`
  ${dialog}
  width: 40rem;
  padding-bottom: 0;
  h2 { margin: 0 0 1.1rem; font-size: 1.375rem; }
  > label { display: grid; gap: 0.35rem; margin-bottom: 1rem; font-weight: 550; }
  > label > input:not([type='checkbox']), textarea { ${field} font-weight: 400; }
  textarea { min-height: 5rem; resize: vertical; }
  .line { margin-bottom: 1rem; }
  .line > b { font-weight: 550; }
  label.check { display: flex; align-items: center; gap: 0.6rem; min-height: 40px; font-weight: 450; cursor: pointer; input { width: 20px; height: 20px; margin: 0; } }
  .more { display: flex; flex-wrap: wrap; gap: 0 0.4rem; margin: 0 0 0.75rem -0.6rem; }
  > footer {
    position: sticky;
    bottom: 0;
    margin: 0 -1.5rem;
    padding: 0.9rem 1.5rem calc(0.9rem + env(safe-area-inset-bottom));
    border-top: 1px solid ${({ theme }) => theme.border};
    background: ${({ theme }) => theme.background};
  }
`;

const FIELDS = ['title', 'answer', 'clinicalInfo', 'difficulty', 'tags', 'public'];
const EMPTY = { title: '', answer: '', clinicalInfo: '', difficulty: 1, tags: [], public: false };

export default function CaseEditor({ cas, onClose, onSaved }) {
  const [before] = useState(() => Object.fromEntries(FIELDS.map((key) => [key, cas[key] ?? EMPTY[key]])));
  const [values, setValues] = useState(before);
  const [saving, setSaving] = useState(false);
  const box = useRef(null);
  const changed = FIELDS.filter((key) => JSON.stringify(values[key]) !== JSON.stringify(before[key]));
  const leaveFreely = useUnsaved(changed.length > 0);
  const set = (key, value) => setValues((prev) => ({ ...prev, [key]: value }));

  const close = async () => {
    if (changed.length && !await ask({ title: 'Fermer sans enregistrer ?', text: 'Tes modifications seront perdues.', confirm: 'Fermer sans enregistrer', cancel: 'Continuer à modifier', danger: true })) return;
    leaveFreely();
    onClose();
  };

  // Le clavier reste dans la fenêtre, puis retourne là où il était.
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const previous = document.activeElement;
    box.current.querySelector('input').focus();
    const onKeyDown = (event) => {
      if (document.querySelector('[role="alertdialog"]')) return; // la question posée par-dessus a la main
      if (event.key === 'Escape' && !event.defaultPrevented) latest.current();
      if (event.key !== 'Tab') return;
      const stops = [...box.current.querySelectorAll('input, textarea, button, a[href]')].filter((el) => !el.disabled);
      const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement !== edge && box.current.contains(document.activeElement)) return;
      event.preventDefault();
      (event.shiftKey ? stops[stops.length - 1] : stops[0]).focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus?.({ preventScroll: true });
    };
  }, []);

  const save = async () => {
    if (!values.title.trim()) { say('Donne un titre au cas.', { error: true }); return; }
    if (!changed.length) { onClose(); return; }
    setSaving(true);
    const changes = Object.fromEntries(changed.map((key) => [key, typeof values[key] === 'string' ? values[key].trim() : values[key]]));
    try {
      await axios.patch(`/cases/${cas._id}`, changes);
      leaveFreely();
      say('Cas enregistré.');
      onSaved(changes);
    } catch (error) {
      console.error('Erreur lors de la modification du cas:', error);
      if (![401, 500].includes(error.response?.status)) say("Le cas n'a pas pu être enregistré. Vérifie ta connexion.", { error: true });
      setSaving(false);
    }
  };

  return (
    <Overlay>
      <Box ref={box} role="dialog" aria-modal="true" aria-label={`Modifier ${caseName(cas)}`}>
        <h2>Modifier {caseName(cas).toLowerCase()}</h2>
        <label>Titre<input type="text" maxLength={200} value={values.title} onChange={(e) => set('title', e.target.value)} /></label>
        <label>Réponse<textarea maxLength={1000} value={values.answer} onChange={(e) => set('answer', e.target.value)} /></label>
        <label>Contexte clinique<textarea maxLength={2000} value={values.clinicalInfo} onChange={(e) => set('clinicalInfo', e.target.value)} /></label>
        <div className="line"><DifficultyRating value={values.difficulty} onChange={(value) => set('difficulty', value)} /></div>
        <div className="line">
          <b>Étiquettes</b>
          <TagEditor tags={values.tags} onAdd={(tag) => set('tags', [...new Set([...values.tags, tag])])} onRemove={(tag) => set('tags', values.tags.filter((t) => t !== tag))} />
        </div>
        <label className="check"><input type="checkbox" checked={values.public} onChange={(e) => set('public', e.target.checked)} />Partager avec les autres utilisateurs</label>
        <div className="more">
          <TextLink to={`/cases?cas=${cas._id}`}>Images et séries</TextLink>
          <TextLink to={`/sheet-editor/${cas._id}`}>{cas.hasSheet ? 'Modifier la fiche' : 'Écrire la fiche'}</TextLink>
        </div>
        <footer>
          <Actions>
            <PrimaryButton onClick={save} disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</PrimaryButton>
            <QuietButton onClick={close}>Annuler</QuietButton>
          </Actions>
        </footer>
      </Box>
    </Overlay>
  );
}
