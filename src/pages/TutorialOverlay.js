// Guide pas à pas : une capture, son explication, et deux boutons.
import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { Actions, PrimaryButton, QuietButton } from '../components/shared/Page';

const Scrim = styled.div`
  position: fixed;
  inset: 0;
  z-index: 1300;
  overflow-y: auto;
  padding: clamp(0rem, 4vw, 3rem);
  background: ${({ theme }) => theme.shadowStrong};
`;

const Sheet = styled.div`
  max-width: 900px;
  margin: 0 auto;
  padding: clamp(1rem, 3vw, 2rem);
  border-radius: ${({ theme }) => theme.radii.sheet};
  background: ${({ theme }) => theme.background};
  color: ${({ theme }) => theme.text};
  img { display: block; width: 100%; height: auto; border: 1px solid ${({ theme }) => theme.border}; border-radius: ${({ theme }) => theme.radii.lg}; }
  h2 { margin: 0 0 0.75rem; font-size: 1.25rem; }
  p { max-width: 68ch; margin: 1rem 0; }
  button { align-self: center; }
`;

function TutorialOverlay({ steps, onClose }) {
  const [current, setCurrent] = useState(0);
  const sheet = useRef(null);
  const last = current === steps.length - 1;
  const step = steps[current];

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') setCurrent((n) => Math.min(n + 1, steps.length - 1));
      if (event.key === 'ArrowLeft') setCurrent((n) => Math.max(n - 1, 0));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose, steps.length]);

  return (
    <Scrim onMouseDown={(e) => { if (!sheet.current?.contains(e.target)) onClose(); }}>
      <Sheet ref={sheet} role="dialog" aria-modal="true" aria-label="Guide pas à pas">
        <h2>{current + 1}. {step.title}</h2>
        {step.image && <img src={step.image} alt={`Capture d'écran : ${step.title}`} />}
        <p>{step.description}</p>
        <Actions>
          <PrimaryButton autoFocus onClick={() => (last ? onClose() : setCurrent(current + 1))}>{last ? 'Terminer' : 'Étape suivante'}</PrimaryButton>
          {current > 0 && <QuietButton onClick={() => setCurrent(current - 1)}>Étape précédente</QuietButton>}
          {!last && <QuietButton onClick={onClose}>Fermer</QuietButton>}
        </Actions>
      </Sheet>
    </Scrim>
  );
}

export default TutorialOverlay;
