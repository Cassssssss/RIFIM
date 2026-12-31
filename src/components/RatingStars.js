// Note sur 10, écrite en chiffres, avec un petit formulaire pour donner la sienne.
import React, { useState } from 'react';
import styled from 'styled-components';
import axios from '../utils/axiosConfig';
import { field } from './shared/designSystem';
import { Actions, DangerButton, PrimaryButton, QuietButton, plural } from './shared/Page';

const Score = styled.span`
  color: ${({ theme }) => theme.textSecondary};
`;

const Form = styled.form`
  width: 100%;
  max-width: 34rem;
  margin: 0.5rem 0 0.75rem;
  display: grid;
  gap: 0.75rem;

  label { display: grid; gap: 0.25rem; }
  input { ${field} max-width: 7rem; }
  textarea { ${field} min-height: 5rem; resize: vertical; }
`;

const ErrorText = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.error};
`;

const NOUNS = { protocol: 'protocole', case: 'cas', questionnaire: 'questionnaire' };

const format = (value) => (Number(value) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 });

function RatingStars({ itemId, itemType, averageRating = 0, ratingsCount = 0, userRating = null, onRatingUpdate, readonly = false }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(userRating || '');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const url = `/${itemType}s/${itemId}/rate`;

  const send = async (request, fallback, nextUserRating) => {
    setLoading(true);
    setError('');
    try {
      const { data } = await request();
      // Le serveur renvoie la moyenne recalculée ; la note de la personne vient d'ici.
      onRatingUpdate?.({
        averageRating: data?.averageRating ?? averageRating,
        ratingsCount: data?.ratingsCount ?? ratingsCount,
        userRating: nextUserRating,
      });
      setOpen(false);
      return true;
    } catch (err) {
      console.error(fallback, err);
      setError(err.response?.data?.message || fallback);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    const rating = Number(value);
    send(() => axios.post(url, { rating, comment: comment.trim() }), "La note n'a pas pu être enregistrée.", rating);
  };

  const remove = async () => {
    const done = await send(() => axios.delete(url), "La note n'a pas pu être supprimée.", null);
    if (done) { setValue(''); setComment(''); }
  };

  const score = ratingsCount > 0 ? `Noté ${format(averageRating)} sur 10 (${plural(ratingsCount, 'avis', 'avis')})` : 'Pas encore noté';
  if (readonly) return <Score>{score}</Score>;

  return (
    <>
      <Score>{score}</Score>
      {!open && (
        <QuietButton onClick={() => { setValue(userRating || ''); setOpen(true); }}>
          {userRating ? `Changer ma note (${format(userRating)})` : `Noter ce ${NOUNS[itemType] || 'contenu'}`}
        </QuietButton>
      )}
      {open && (
        <Form onSubmit={submit}>
          <label>
            Ta note, de 0 à 10
            <input type="number" min="0" max="10" step="0.5" required autoFocus value={value} onChange={(e) => setValue(e.target.value)} disabled={loading} />
          </label>
          <label>
            Commentaire (facultatif)
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} disabled={loading} />
          </label>
          {error && <ErrorText role="alert">{error}</ErrorText>}
          <Actions>
            <PrimaryButton type="submit" disabled={loading}>{loading ? 'Envoi…' : 'Enregistrer la note'}</PrimaryButton>
            <QuietButton onClick={() => { setOpen(false); setError(''); }} disabled={loading}>Annuler</QuietButton>
            {userRating ? <DangerButton onClick={remove} disabled={loading}>Supprimer ma note</DangerButton> : null}
          </Actions>
        </Form>
      )}
    </>
  );
}

export default RatingStars;
