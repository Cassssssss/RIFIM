// Protocoles : la liste à gauche, le protocole choisi à droite. Sur téléphone,
// la liste puis, au toucher, le protocole en pleine page.
//
// Trois adresses pour une même page : /protocols/personal, /protocols/public et
// /protocols/view/:id. La liste reste en place quand on passe de l'une à l'autre.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import styled from 'styled-components';
import { ChevronLeft } from 'lucide-react';
import axios from '../utils/axiosConfig';
import LoadingSpinner from '../components/LoadingSpinner';
import ProtocolDetail from '../components/ProtocolDetail';
import ProtocolList, { ProtocolFilters, useProtocolFilters } from '../components/ProtocolList';
import { reviewFirst } from '../utils/protocolVersions';
import { ActionLink, FullSheet, Notice, Pager, SearchField, Segmented } from '../components/shared/Page';

const Panes = styled(FullSheet)`
  display: grid;
  grid-template-columns: 350px minmax(0, 1fr);
  @media (min-width: 901px) { height: var(--pane-h); }
  @media (max-width: 1200px) { grid-template-columns: 290px minmax(0, 1fr); }
  @media (max-width: 900px) {
    display: block;
    ${({ $reading }) => ($reading ? '> .list { display: none; }' : '> .detail { display: none; }')}
  }
  @media print { display: block; height: auto; > .list { display: none; } > .detail { display: block; overflow: visible; } }

  > .list {
    padding: 20px 10px 40px;
    overflow-y: auto;
    border-right: 1px solid ${({ theme }) => theme.border};
    @media (max-width: 900px) { border: 0; padding: 16px 6px 48px; }
  }
  > .detail { overflow-y: auto; scroll-behavior: smooth; }
  .top { display: grid; gap: 10px; margin: 0 10px 12px; }
  .top > div:first-child { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 40px; }
  h1 { font-size: 1.5rem; letter-spacing: -0.022em; }
  .list > .aside { margin-left: 10px; margin-right: 10px; }
`;

const Back = styled(Link)`
  display: none;
  align-items: center;
  gap: 4px;
  margin: 8px 8px 0;
  padding: 9px 10px 9px 4px;
  color: ${({ theme }) => theme.primary};
  font-weight: 600;
  text-decoration: none;
  svg { width: 20px; height: 20px; }
  @media (max-width: 900px) { display: inline-flex; }
  @media print { display: none; }
`;

const SORTS = [{ value: 'region', label: 'Région' }, { value: 'popular', label: 'Lus' }, { value: 'recent', label: 'Récents' }, { value: 'rating', label: 'Notés' }];

export default function ProtocolsPage() {
  const { id } = useParams();
  const { pathname, state: from } = useLocation();
  const navigate = useNavigate();
  const detail = useRef(null);

  // Quand on arrive directement sur un protocole, c'est lui qui dit de quelle liste il vient.
  const [scope, setScope] = useState(() => (pathname === '/protocols/public' || from?.shared ? 'shared' : 'mine'));
  useEffect(() => {
    if (pathname === '/protocols/public') setScope('shared');
    if (pathname === '/protocols/personal') setScope('mine');
  }, [pathname]);
  const shared = scope === 'shared';

  const [protocols, setProtocols] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sort, setSort] = useState('region');
  const state = useProtocolFilters(protocols);

  const fetchProtocols = useCallback(async (nextPage = 1) => {
    setLoading(true);
    setError('');
    try {
      const { data } = await axios.get(shared ? '/protocols/public' : '/protocols/my', { params: { page: nextPage, limit: 100, ...(shared && { sortBy: sort === 'region' ? 'alphabetical' : sort }) } });
      setProtocols(Array.isArray(data?.protocols) ? data.protocols : []);
      setPage(nextPage);
      setTotalPages(data?.totalPages || 0);
    } catch (err) {
      console.error('Erreur lors du chargement des protocoles:', err);
      setProtocols([]);
      setError('Impossible de charger les protocoles. Recharge la page pour réessayer.');
    } finally {
      setLoading(false);
    }
  }, [shared, sort]);

  useEffect(() => { fetchProtocols(1); }, [fetchProtocols]);

  // Sur ordinateur, le premier de la liste s'ouvre tout seul.
  const grouped = !shared || sort === 'region';
  const currentId = id || (grouped ? reviewFirst(state.filtered)[0]?.protocols[0] : state.filtered[0])?._id;
  useEffect(() => { detail.current?.scrollTo?.({ top: 0, behavior: 'instant' }); if (id) window.scrollTo?.({ top: 0 }); }, [currentId, id]);

  const home = shared ? '/protocols/public' : '/protocols/personal';

  const copied = async (protocol) => {
    if (shared) return;
    await fetchProtocols(1);
    if (protocol?._id) navigate(`/protocols/view/${protocol._id}`);
  };
  const removed = (removedId) => {
    setProtocols((list) => list.filter((p) => p._id !== removedId));
    navigate(home, { replace: true });
  };

  return (
    <Panes $reading={Boolean(id)}>
      <div className="list">
        <div className="top">
          <div>
            <h1>{shared ? 'Protocoles partagés' : 'Mes protocoles'}</h1>
            {!shared && <ActionLink to="/protocols/create" aria-label="Nouveau protocole">Nouveau</ActionLink>}
          </div>
          <SearchField label="Rechercher un protocole" value={state.search} onChange={state.setSearch} />
          <ProtocolFilters state={state} />
          {shared && protocols.length > 1 && <div><Segmented label="Trier" options={SORTS} value={sort} onChange={setSort} /></div>}
        </div>
        {loading && !protocols.length ? <LoadingSpinner className="aside" /> : error ? <Notice className="aside" error>{error}</Notice> : state.filtered.length === 0 ? (
          <Notice className="aside" title="Aucun protocole">
            {state.isFiltering ? 'Aucun ne correspond. Retire un filtre ou raccourcis la recherche.' : shared ? "Personne n'a encore partagé de protocole validé." : "Tu n'as pas encore de protocole."}
          </Notice>
        ) : (
          <>
            <ProtocolList
              protocols={state.filtered}
              currentId={currentId}
              shared={shared}
              grouped={grouped}
              noteOf={(p) => (shared ? `par ${p.user?.username || 'un utilisateur'}` : p.status === 'Brouillon' ? 'brouillon' : '')}
            />
            <Pager page={page} total={totalPages} onChange={fetchProtocols} />
          </>
        )}
      </div>
      <div className="detail" ref={detail}>
        {id && <Back to={home}><ChevronLeft />{shared ? 'Protocoles partagés' : 'Mes protocoles'}</Back>}
        {currentId && (
          <ProtocolDetail
            key={currentId}
            id={currentId}
            initial={protocols.find((p) => p._id === currentId)}
            opened={Boolean(id)}
            onLoaded={(fresh, isOwner) => {
              if (id) setScope(isOwner ? 'mine' : 'shared');
              // Vérifié sans avoir été ouvert : il quitte la tête de liste, on reste dessus.
              else navigate(`/protocols/view/${fresh._id}`, { replace: true });
              // La liste peut dater d'avant une modification : elle suit ce qui vient d'être relu.
              setProtocols((list) => list.map((p) => (p._id === fresh._id ? { ...p, ...fresh } : p)));
            }}
            onCopied={copied}
            onRemoved={removed}
          />
        )}
      </div>
    </Panes>
  );
}
