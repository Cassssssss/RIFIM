// Questions et messages du site, à la place des fenêtres du navigateur.
//   if (await ask({ title, text, confirm: 'Supprimer', danger: true })) …
//   say('Fiche enregistrée') ; say("L'envoi a échoué", { error: true })
import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { dialog, overlay } from './designSystem';
import { Actions, Button, PrimaryButton, QuietButton } from './Page';

let host = null;
const waiting = [];
const send = (kind, value) => { if (host) host(kind, value); else waiting.push([kind, value]); };

export const ask = (question) => new Promise((resolve) => { send('question', { ...question, resolve }); });
export const say = (text, { error = false } = {}) => send('message', { text, error });

const Overlay = styled.div`
  ${overlay}
  z-index: 1500;
`;

const Box = styled.div`
  ${dialog}
  width: 30rem;
  h2 { margin: 0 0 0.5rem; font-size: 1.375rem; overflow-wrap: anywhere; }
  p { margin: 0 0 1.25rem; color: ${({ theme }) => theme.textSecondary}; }
`;

// Au-dessus des barres d'enregistrement, qui sont collées en bas.
const Message = styled.div`
  position: fixed;
  left: 50%;
  bottom: calc(5.5rem + env(safe-area-inset-bottom));
  z-index: 1600;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: max-content;
  max-width: min(34rem, calc(100vw - 2rem));
  padding: 0.7rem 1rem;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.text};
  color: ${({ theme }) => theme.background};
  box-shadow: ${({ theme }) => theme.shadows.menu};
  button { flex: none; min-height: 32px; margin: -0.25rem -0.5rem -0.25rem 0; color: inherit; &:hover:not(:disabled) { background: none; color: inherit; text-decoration: underline; } }
`;

export default function DialogHost() {
  const [questions, setQuestions] = useState([]);
  const [message, setMessage] = useState(null);
  const box = useRef(null);
  const question = questions[0];

  useEffect(() => {
    host = (kind, value) => (kind === 'question' ? setQuestions((list) => [...list, value]) : setMessage(value));
    waiting.splice(0).forEach(([kind, value]) => host(kind, value));
    return () => { host = null; };
  }, []);

  // Un message disparaît seul ; une erreur reste assez longtemps pour être lue.
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(null), message.error ? 9000 : 4000);
    return () => clearTimeout(timer);
  }, [message]);

  const answer = (value) => {
    question.resolve(value);
    setQuestions((list) => list.slice(1));
  };

  // Le clavier reste dans la fenêtre, puis retourne là où il était.
  useEffect(() => {
    if (!question) return undefined;
    const before = document.activeElement;
    const buttons = () => [...box.current.querySelectorAll('button')];
    buttons()[question.danger ? 1 : 0].focus();
    const onKeyDown = (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') { event.preventDefault(); answer(false); }
      if (event.key === 'Tab') {
        event.preventDefault();
        const list = buttons();
        list[(list.indexOf(document.activeElement) + 1) % list.length].focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      before?.focus?.({ preventScroll: true });
    };
  }, [question]);

  return (
    <>
      {question && (
        <Overlay>
          <Box ref={box} role="alertdialog" aria-modal="true" aria-label={question.title}>
            <h2>{question.title}</h2>
            {question.text && <p>{question.text}</p>}
            <Actions>
              <PrimaryButton onClick={() => answer(true)}>{question.confirm || 'Continuer'}</PrimaryButton>
              <Button onClick={() => answer(false)}>{question.cancel || 'Annuler'}</Button>
            </Actions>
          </Box>
        </Overlay>
      )}
      {message && (
        <Message role={message.error ? 'alert' : 'status'}>
          <span>{message.text}</span>
          <QuietButton onClick={() => setMessage(null)}>Fermer</QuietButton>
        </Message>
      )}
    </>
  );
}
