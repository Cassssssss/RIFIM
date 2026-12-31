// Accueil : le dernier cas en grand, et à côté la recherche et ce qu'on a
// modifié en dernier.
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { FileText, ListChecks } from 'lucide-react';
import axios from '../utils/axiosConfig';
import LoadingSpinner from '../components/LoadingSpinner';
import CaseScrubber, { stackOf } from '../components/CaseScrubber';
import { caseImage } from '../components/CaseSheet';
import { Brains } from '../components/shared/DifficultyRating';
import { ActionLink, Actions, ButtonLink, FullSheet, Notice, SearchField, formatDay } from '../components/shared/Page';
import { firstImage, safeUrl } from '../utils/protocolVersions';
import { normalize } from '../utils/tagFilters';
import { caseName } from '../utils/caseList';

const Layout = styled(FullSheet)`
  display: grid;
  grid-template-columns: ${({ $viewer }) => ($viewer ? 'minmax(0, 1fr) minmax(340px, 0.5fr)' : 'minmax(0, 720px)')};
  @media (min-width: 901px) { height: var(--pane-h); }
  @media (max-width: 900px) { display: block; > :first-child:not(:only-child) { height: min(104vw, 62vh); } }
`;

const Side = styled.div`
  padding: 22px 16px 28px;
  overflow-y: auto;
  > input { margin: 0 10px; width: calc(100% - 20px); min-height: 46px; }
  > h1 { margin: 28px 10px 8px; font-size: 1.375rem; }
  > div:not([role='list']), > p { margin-left: 10px; margin-right: 10px; }
  @media (max-width: 900px) { padding: 18px 6px 40px; }
`;

const Item = styled(Link)`
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr) auto;
  gap: 14px;
  align-items: center;
  padding: 7px 10px;
  border-radius: ${({ theme }) => theme.radii.lg};
  color: ${({ theme }) => theme.textSecondary};
  font-size: 0.90625rem;
  text-decoration: none;
  &:hover { background: ${({ theme }) => theme.hover}; }
  b {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    color: ${({ theme }) => theme.text};
    font-size: 0.96875rem;
    font-weight: 600;
    line-height: 1.3;
  }
`;

const Thumb = styled.span`
  display: grid;
  place-items: center;
  width: 58px;
  height: 58px;
  overflow: hidden;
  border-radius: 9px;
  background: ${({ theme, $film }) => ($film ? theme.film : theme.segment)};
  color: ${({ theme }) => theme.primary};
  img { width: 100%; height: 100%; object-fit: cover; }
  svg { width: 24px; height: 24px; stroke-width: 1.7; }
`;

const SOURCES = [
  { url: '/questionnaires/my', key: 'questionnaires', kind: 'Questionnaire', to: (id) => `/use/${id}` },
  { url: '/cases/my', key: 'cases', kind: 'Cas', to: (id) => `/radiology-viewer/${id}` },
  { url: '/protocols/my', key: 'protocols', kind: 'Protocole', to: (id) => `/protocols/view/${id}` },
];

const RECENT = 9;
const FOUND = 30;

const imageOf = (item) => (item.kind === 'Cas' ? caseImage(item) : item.kind === 'Protocole' ? safeUrl(firstImage(item)?.url) : '');

function Preview({ item }) {
  const [broken, setBroken] = useState(false);
  const src = imageOf(item);
  if (src && !broken) return <Thumb $film><img src={src} alt="" loading="lazy" onError={() => setBroken(true)} /></Thumb>;
  return <Thumb $film={item.kind === 'Cas'}>{item.kind === 'Questionnaire' ? <FileText /> : item.kind === 'Protocole' ? <ListChecks /> : null}</Thumb>;
}

function Home() {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let current = true;
    Promise.all(SOURCES.map(async (source) => {
      try {
        const { data } = await axios.get(source.url, { params: { limit: 100 } });
        const list = Array.isArray(data) ? data : data?.[source.key] || [];
        return list.map((item) => ({ ...item, kind: source.kind, to: source.to(item._id), date: item.updatedAt || item.createdAt }));
      } catch (error) {
        console.error(`Chargement impossible : ${source.url}`, error);
        return null;
      }
    })).then((lists) => {
      if (!current) return;
      setFailed(lists.every((list) => list === null));
      setItems(lists.flatMap((list) => list || []).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)));
      setIsLoading(false);
    });
    return () => { current = false; };
  }, []);

  const term = normalize(search);
  const lastCase = useMemo(() => items.find((item) => item.kind === 'Cas' && stackOf(item).length > 0), [items]);
  const shown = useMemo(() => {
    if (!term) return items.filter((item) => item !== lastCase).slice(0, RECENT);
    return items.filter((item) => [item.title, ...(item.tags || [])].some((text) => normalize(text).includes(term))).slice(0, FOUND);
  }, [items, term, lastCase]);

  if (isLoading) return <LoadingSpinner />;

  // Le diagnostic d'un cas n'est écrit que si on le cherche par son nom.
  const nameOf = (item) => (item.kind === 'Cas' && !term ? caseName(item) : item.title || 'Sans titre');
  const detailOf = (item) => (item.kind === 'Cas' ? (item.difficulty ? <>Cas <Brains value={item.difficulty} size={15} /></> : 'Cas') : item.kind);

  return (
    <Layout $viewer={Boolean(lastCase)}>
      {lastCase && <CaseScrubber cas={lastCase} title={caseName(lastCase)} to={lastCase.to} />}
      <Side>
        <SearchField label="Un cas, un compte rendu, un protocole" value={search} onChange={setSearch} />
        <h1>{term ? 'Résultats' : 'Modifiés en dernier'}</h1>
        {failed ? (
          <Notice error>Impossible de charger tes contenus. Recharge la page pour réessayer.</Notice>
        ) : shown.length > 0 ? (
          <div role="list">
            {shown.map((item) => (
              <Item key={`${item.kind}-${item._id}`} to={item.to} role="listitem">
                <Preview item={item} />
                <span><b>{nameOf(item)}</b>{detailOf(item)}</span>
                <span>{formatDay(item.date)}</span>
              </Item>
            ))}
          </div>
        ) : term ? (
          <Notice title="Rien à ce nom">La recherche porte sur les titres et les étiquettes de tes propres contenus.</Notice>
        ) : (
          <>
            <Notice>Tes questionnaires, tes cas et tes protocoles apparaîtront ici.</Notice>
            <Actions as="div">
              <ActionLink to="/cases">Importer un cas</ActionLink>
              <ButtonLink to="/create">Créer un questionnaire</ButtonLink>
            </Actions>
          </>
        )}
      </Side>
    </Layout>
  );
}

export default Home;
