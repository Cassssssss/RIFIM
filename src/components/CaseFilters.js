import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import styled from 'styled-components';
import { Brain, Eye, EyeOff } from 'lucide-react';
import { Button } from './shared/Page';
import UnifiedFilterSystem from './shared/UnifiedFilterSystem';
import { normalize } from '../utils/tagFilters';
import { caseName, recallView, rememberList, rememberView } from '../utils/caseList';

const Size = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  color: ${({ theme }) => theme.textSecondary};
  input { width: 96px; }
  @media (max-width: 900px) { display: none; }
`;

const Level = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  svg { width: 14px; height: 14px; color: ${({ theme }) => theme.action}; fill: ${({ theme }) => theme.action}38; }
`;

const PER_PAGE = 24;
const RESULTS = { 'Pas encore faits': 'todo', 'À revoir': 'review', Trouvés: 'found' };
const toggleReset = (setter, setPage) => (value) => { setter(value); setPage(1); };

/** « 12 » ou « cas 12 » : le numéro exact d'un cas, sinon rien. */
const numberIn = (term) => Number(term.match(/^(?:cas\s*)?(\d+)$/)?.[1]) || null;

/**
 * Recherche, filtres et réglages d'affichage communs aux deux planches de cas. Tout porte sur la liste entière.
 * from : l'adresse de la page. Au retour d'un cas, on retrouve ses filtres, sa page et le cas quitté.
 */
export function useCaseFilters(cases, from, extraText = () => '') {
  const { state: arrival } = useLocation();
  const arrivedBack = useNavigationType() === 'POP' || Boolean(arrival?.keep);
  const [saved] = useState(() => (arrivedBack ? recallView(from) : {}));
  const [search, setSearch] = useState(saved.search || '');
  const [difficulty, setDifficulty] = useState(saved.difficulty || []);
  const [tags, setTags] = useState(saved.tags || []);
  const [results, setResults] = useState(saved.results || []);
  const [showTitles, setShowTitles] = useState(Boolean(saved.showTitles));
  const [size, setSize] = useState(saved.size || 210);
  const [page, setPage] = useState(saved.page || 1);

  const allTags = useMemo(() => [...new Set(cases.flatMap((c) => c.tags || []))].sort((a, b) => a.localeCompare(b, 'fr')), [cases]);

  const filtered = useMemo(() => {
    const term = normalize(search);
    const number = numberIn(term);
    return cases.filter((c) => {
      if (term && c.number !== number && ![c.title, ...(c.tags || []), extraText(c)].some((text) => normalize(text).includes(term))) return false;
      if (difficulty.length && !difficulty.includes(String(c.difficulty || 1))) return false;
      if (results.length && !results.some((name) => RESULTS[name] === (c.attempt || 'todo'))) return false;
      return !tags.length || (c.tags || []).some((tag) => tags.includes(tag));
    });
  }, [cases, search, difficulty, tags, results, extraText]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const current = Math.min(page, totalPages);

  // Le cas ouvert ensuite connaîtra son précédent et son suivant dans cette liste-ci.
  useEffect(() => { if (cases.length) rememberList(from, filtered); }, [from, cases, filtered]);
  useEffect(() => {
    if (cases.length) rememberView(from, { search, difficulty, tags, results, showTitles, size, page: current });
  }, [from, cases, search, difficulty, tags, results, showTitles, size, current]);

  // De retour d'un cas, on remet la liste à sa hauteur, même s'il a été atteint avec « suivant ».
  const target = useRef(arrival?.keep || null);
  useEffect(() => {
    if (!target.current || !cases.length) return;
    const index = filtered.findIndex((c) => c._id === target.current);
    if (index < 0) { target.current = null; return; } // il ne répond plus aux filtres
    if (index >= 0 && Math.floor(index / PER_PAGE) + 1 !== current) { setPage(Math.floor(index / PER_PAGE) + 1); return; }
    document.getElementById(`cas-${target.current}`)?.scrollIntoView({ block: 'center', behavior: 'instant' });
    target.current = null;
  }, [cases, filtered, current]);

  const changePage = (next) => { setPage(next); window.scrollTo({ top: 0, behavior: 'instant' }); };

  const filters = [
    { key: 'difficulty', title: 'Difficulté', allLabel: 'Tous', inline: true, renderOption: (o) => <Level>{o}<Brain aria-hidden="true" /></Level>, hintOf: (o) => `Difficulté ${o} sur 5`, options: ['1', '2', '3', '4', '5'], selectedValues: difficulty, onChange: toggleReset(setDifficulty, setPage) },
    { key: 'results', title: 'Résultat', options: Object.keys(RESULTS), selectedValues: results, onChange: toggleReset(setResults, setPage) },
  ];
  if (allTags.length) filters.push({ key: 'tags', title: 'Étiquettes', options: allTags, selectedValues: tags, onChange: toggleReset(setTags, setPage) });

  return {
    filtered, filters, search, setSearch: toggleReset(setSearch, setPage), showTitles, setShowTitles, size, setSize,
    shown: filtered.slice((current - 1) * PER_PAGE, current * PER_PAGE), page: current, totalPages, setPage: changePage,
    titleOf: (c) => (showTitles ? `${caseName(c)} : ${c.answer || c.title || 'sans titre'}` : caseName(c)),
    isFiltering: Boolean(search.trim() || difficulty.length || tags.length || results.length),
  };
}

export default function CaseFilters({ state }) {
  return (
    <>
      <UnifiedFilterSystem filters={state.filters} />
      <Button onClick={() => state.setShowTitles(!state.showTitles)}>
        {state.showTitles ? <EyeOff /> : <Eye />}{state.showTitles ? 'Masquer les diagnostics' : 'Voir les diagnostics'}
      </Button>
      <Size>Taille<input type="range" min="130" max="400" step="10" value={state.size} onChange={(e) => state.setSize(Number(e.target.value))} aria-label="Taille des images" /></Size>
    </>
  );
}
