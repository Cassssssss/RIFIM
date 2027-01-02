// Colonne de gauche des protocoles : recherche, filtres, puis la liste.
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { ListChecks } from 'lucide-react';
import UnifiedFilterSystem from './shared/UnifiedFilterSystem';
import { normalize } from '../utils/tagFilters';
import { firstImage, formatMinutes, needsReview, reviewFirst, safeUrl, totalOf, versionSummaries } from '../utils/protocolVersions';

const Entry = styled(Link)`
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr);
  gap: 13px;
  align-items: center;
  padding: 7px 10px;
  border-radius: ${({ theme }) => theme.radii.lg};
  color: ${({ theme }) => theme.textSecondary};
  font-size: 0.90625rem;
  text-decoration: none;
  &:hover { background: ${({ theme }) => theme.hover}; }
  &[aria-current] { background: ${({ theme }) => theme.selected}; }
  b { display: block; color: ${({ theme }) => theme.text}; font-size: 0.96875rem; font-weight: 600; line-height: 1.3; }
  &[aria-current] b { color: ${({ theme }) => theme.primary}; }
  .thumb { display: grid; place-items: center; width: 58px; height: 58px; overflow: hidden; border-radius: 9px; background: ${({ theme }) => theme.segment}; color: ${({ theme }) => theme.primary}; }
  img { width: 100%; height: 100%; object-fit: cover; object-position: 30% center; background: ${({ theme }) => theme.film}; }
  svg { width: 24px; height: 24px; stroke-width: 1.7; }
  em { color: ${({ theme }) => theme.warning}; font-style: normal; font-weight: 600; }
`;

const Region = styled.h2`
  margin: 18px 10px 4px;
  color: ${({ theme }) => theme.textSecondary};
  font-size: 0.90625rem;
  font-weight: 600;
  &:first-child { margin-top: 4px; }
  &[data-review] { color: ${({ theme }) => theme.warning}; font-size: 1rem; }
`;

// Ordre alphabétique, « Autre » en dernier.
const uniq = (values) => [...new Set(values.filter(Boolean))].sort((a, b) => (a === 'Autre') - (b === 'Autre') || a.localeCompare(b, 'fr'));

export function useProtocolFilters(protocols) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState([]);
  const [region, setRegion] = useState([]);

  const filtered = useMemo(() => {
    const term = normalize(search);
    return protocols.filter((p) => {
      if (term && ![p.title, p.indication, p.description, ...(p.tags || [])].some((text) => normalize(text).includes(term))) return false;
      return (!type.length || type.includes(p.imagingType)) && (!region.length || region.includes(p.anatomicalRegion));
    });
  }, [protocols, search, type, region]);

  // On ne propose que les valeurs réellement présentes.
  const filters = [
    { key: 'type', title: 'Imagerie', options: uniq(protocols.map((p) => p.imagingType)), selectedValues: type, onChange: setType },
    { key: 'region', title: 'Région', options: uniq(protocols.map((p) => p.anatomicalRegion)), selectedValues: region, onChange: setRegion },
  ].filter((f) => f.options.length > 1);

  return { filtered, filters, search, setSearch, isFiltering: Boolean(search.trim() || type.length || region.length) };
}

export const ProtocolFilters = ({ state }) => (state.filters.length > 0 ? <UnifiedFilterSystem filters={state.filters} /> : null);

// « 8 min 30 à 16 min 30 », de la version la plus courte à la plus longue.
export function rangeText(protocol) {
  const times = (protocol.versions?.length ? versionSummaries(protocol).map((v) => v.minutes) : [totalOf(protocol.sequences || [])]).filter(Boolean).sort((a, b) => a - b);
  if (!times.length) return protocol.imagingType || '';
  const [first, last] = [formatMinutes(times[0]), formatMinutes(times[times.length - 1])];
  return first === last ? first : `${first} à ${last}`;
}

// `grouped` : rangés par région, avec un titre au-dessus de chacune. Ceux qui restent à vérifier passent devant.
export default function ProtocolList({ protocols, currentId, shared, noteOf, grouped }) {
  const entry = (p) => {
    const image = safeUrl(firstImage(p)?.url);
    return (
      <Entry key={p._id} to={`/protocols/view/${p._id}`} state={{ shared }} aria-current={p._id === currentId ? 'true' : undefined}>
        <span className="thumb">{image ? <img src={image} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : <ListChecks />}</span>
        <span><b>{p.title}</b>{[rangeText(p), noteOf?.(p)].filter(Boolean).join(', ')}{needsReview(p) && <>, <em>à vérifier</em></>}</span>
      </Entry>
    );
  };
  if (!grouped) return protocols.map(entry);
  return reviewFirst(protocols).map(({ region, review, protocols: list }) => (
    <React.Fragment key={region}><Region data-review={review}>{region}{review && ` (${list.length})`}</Region>{list.map(entry)}</React.Fragment>
  ));
}
