import React, { useState } from 'react';
import styled from 'styled-components';
import { field } from './designSystem';
import { QuietButton, TextButton } from './Page';

const Line = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.4rem;
  margin-top: 0.35rem;
  > span {
    display: inline-flex;
    align-items: center;
    padding-left: 0.65rem;
    border-radius: ${({ theme }) => theme.radii.sm};
    background: ${({ theme }) => theme.segment};
    font-size: 0.90625rem;
  }
`;

const Remove = styled.button`
  border: 0;
  background: none;
  font: inherit;
  min-width: 28px;
  min-height: 28px;
  padding: 0;
  cursor: pointer;
  color: ${({ theme }) => theme.textSecondary};
  &:hover { color: ${({ theme }) => theme.error}; }
  @media (pointer: coarse) { min-width: 36px; min-height: 40px; }
`;

const Form = styled.form`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  input { ${field} width: 12rem; min-height: 36px; padding: 0.3rem 0.6rem; }
`;

// Étiquettes modifiables : chacune se retire d'un clic, l'ajout s'ouvre en place.
// `onDone` : l'éditeur a été ouvert exprès, on peut le refermer.
export default function TagEditor({ tags = [], onAdd, onRemove, onDone }) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState('');

  const submit = (event) => {
    event.preventDefault();
    if (!value.trim()) return;
    onAdd(value.trim());
    setValue('');
    setAdding(false);
  };

  return (
    <Line>
      {(tags || []).map((tag) => (
        <span key={tag}>
          {tag}
          <Remove type="button" aria-label={`Retirer l'étiquette ${tag}`} title="Retirer" onClick={() => onRemove(tag)}>×</Remove>
        </span>
      ))}
      {adding ? (
        <Form onSubmit={submit}>
          <input type="text" aria-label="Nouvelle étiquette" autoFocus value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setAdding(false); } }} />
          <TextButton type="submit">Ajouter</TextButton>
          <QuietButton onClick={() => setAdding(false)}>Annuler</QuietButton>
        </Form>
      ) : (
        <QuietButton onClick={() => setAdding(true)}>Ajouter une étiquette</QuietButton>
      )}
      {onDone && !adding && <QuietButton onClick={onDone}>Terminé</QuietButton>}
    </Line>
  );
}
