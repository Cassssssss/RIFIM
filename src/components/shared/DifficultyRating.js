// Difficulté d'un cas : cinq petits cerveaux, allumés selon le niveau.
// (Les étoiles sont réservées aux notes données par les lecteurs.)
import React, { useState } from 'react';
import styled from 'styled-components';
import { Brain } from 'lucide-react';

const STEPS = [1, 2, 3, 4, 5];

const Scale = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  vertical-align: -3px;
  svg { flex: none; width: ${({ $size }) => $size}px; height: ${({ $size }) => $size}px; stroke-width: 2; }
  .on { color: ${({ theme }) => theme.action}; fill: ${({ theme }) => theme.action}38; }
  .off { color: ${({ theme }) => theme.borderControl}; opacity: 0.75; }
`;

const Line = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.5rem;
  color: ${({ theme }) => theme.textSecondary};
`;

const Choice = styled(Scale)`
  gap: 0;
  button {
    display: grid;
    place-items: center;
    min-width: 28px;
    min-height: 32px;
    padding: 0;
    border: 0;
    border-radius: ${({ theme }) => theme.radii.sm};
    background: none;
    color: inherit;
    @media (pointer: coarse) { min-width: 42px; min-height: 42px; }
  }
`;

const clamp = (value) => Math.max(0, Math.min(5, Number(value) || 0));

export function Brains({ value, size = 17 }) {
  const rating = clamp(value);
  const text = `Difficulté ${rating} sur 5`;
  return (
    <Scale $size={size} role="img" aria-label={text} title={text}>
      {STEPS.map((step) => <Brain key={step} aria-hidden="true" className={step <= rating ? 'on' : 'off'} />)}
    </Scale>
  );
}

export default function DifficultyRating({ value = 0, onChange }) {
  const [hovered, setHovered] = useState(0);
  const rating = clamp(value);
  if (!onChange) return <Line>{rating ? <Brains value={rating} /> : 'Difficulté non notée'}</Line>;
  const lit = hovered || rating;
  return (
    <Line>
      <span>Difficulté</span>
      <Choice $size={19} role="group" aria-label="Difficulté sur 5" onPointerLeave={() => setHovered(0)}>
        {STEPS.map((step) => (
          <button
            key={step}
            type="button"
            title={`Difficulté ${step} sur 5`}
            aria-label={`Difficulté ${step} sur 5`}
            aria-pressed={step === rating}
            onPointerEnter={(e) => e.pointerType !== 'touch' && setHovered(step)}
            onClick={() => { setHovered(0); onChange(step); }}
          >
            <Brain aria-hidden="true" className={step <= lit ? 'on' : 'off'} />
          </button>
        ))}
      </Choice>
    </Line>
  );
}
