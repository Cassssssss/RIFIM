// Planche de cas : des images carrées sur fond noir, leur légende dessous.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Check, RotateCcw, Users } from 'lucide-react';
import { Brains } from './shared/DifficultyRating';

export const caseImage = (cas) => {
  if (cas.mainImage) return cas.mainImage;
  const first = cas.folders && cas.folders[0];
  return (first && cas.folderMainImages && cas.folderMainImages[first]) || '';
};

export const Sheet = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(${({ $size }) => $size || 210}px, 46%), 1fr));
  gap: 1.4rem 14px;
`;

const Tile = styled.li`
  min-width: 0;
  scroll-margin: calc(var(--sticky-top) + 140px) 0 24px;
`;

const Frame = styled(Link)`
  display: block;
  position: relative;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radii.xl};
  background: ${({ theme, $empty }) => ($empty ? theme.segment : theme.film)};
  text-decoration: none;
  transition: box-shadow 0.15s;
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  &:hover { box-shadow: 0 0 0 3px ${({ theme }) => theme.action}; }
  span { position: absolute; inset: 0; display: grid; place-items: center; color: ${({ theme }) => theme.textSecondary}; font-weight: 550; }
`;

const Caption = styled.div`
  padding: 0.55rem 2px 0;
  color: ${({ theme }) => theme.textSecondary};
  font-size: 0.90625rem;
  .head { display: flex; align-items: flex-start; gap: 4px; }
  .head > span { display: flex; flex: 1; flex-wrap: wrap; align-items: center; gap: 2px 8px; min-width: 0; }
  .head a { color: ${({ theme }) => theme.text}; font-size: 0.96875rem; font-weight: 600; text-decoration: none; overflow-wrap: anywhere; &:hover { color: ${({ theme }) => theme.primary}; } }
`;

const Marks = styled.p`
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.8rem;
  span { display: inline-flex; align-items: center; gap: 5px; font-weight: 550; }
  svg { width: 15px; height: 15px; flex: none; stroke-width: 2.4; }
  .found { color: ${({ theme }) => theme.success}; }
  .review { color: ${({ theme }) => theme.warning}; }
`;

// Ce qu'il faut savoir d'un cas sans l'ouvrir : fait ou non, partagé ou non.
export function CaseMarks({ cas, shared = cas.public }) {
  if (!cas.attempt && !shared) return null;
  return (
    <Marks>
      {cas.attempt === 'found' && <span className="found"><Check aria-hidden="true" />Trouvé</span>}
      {cas.attempt === 'review' && <span className="review"><RotateCcw aria-hidden="true" />À revoir</span>}
      {shared && <span><Users aria-hidden="true" />Partagé</span>}
    </Marks>
  );
}

export function CaseTile({ cas, title, shared, action, children }) {
  const [broken, setBroken] = useState(false);
  const src = caseImage(cas);
  const to = `/radiology-viewer/${cas._id}`;
  const empty = !src || broken;
  return (
    <Tile id={`cas-${cas._id}`}>
      <Frame to={to} $empty={empty} aria-label={`Ouvrir les images : ${title}`}>
        {empty ? <span>{broken ? 'Image indisponible' : 'Sans image'}</span> : <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} />}
      </Frame>
      <Caption>
        <div className="head">
          <span>
            <Link to={to}>{title}</Link>
            {cas.difficulty ? <Brains value={cas.difficulty} /> : null}
          </span>
          {action}
        </div>
        <CaseMarks cas={cas} shared={shared} />
        {cas.tags && cas.tags.length > 0 && <p>{cas.tags.join(', ')}</p>}
        {children}
      </Caption>
    </Tile>
  );
}
