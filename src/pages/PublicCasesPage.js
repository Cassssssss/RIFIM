// Cas partagés par les autres utilisateurs.
import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import axios from '../utils/axiosConfig';
import { LISTS } from '../utils/caseList';
import { say } from '../components/shared/Dialogs';
import LoadingSpinner from '../components/LoadingSpinner';
import RatingStars from '../components/RatingStars';
import CaseFilters, { useCaseFilters } from '../components/CaseFilters';
import { CaseTile, Sheet } from '../components/CaseSheet';
import { Actions, ListHead, Notice, Page, Pager, QuietButton, SearchField, plural } from '../components/shared/Page';

const HERE = '/public-cases';

const TileActions = styled(Actions)`
  margin: 0.15rem 0 0 -0.6rem;
  flex-direction: column;
  align-items: flex-start;
  gap: 0;
  > span { padding-left: 0.6rem; }
`;

// Jamais l'adresse e-mail : elle n'a pas à être montrée aux autres.
const authorOf = (cas) => {
  if (typeof cas.author === 'string' && !cas.author.includes('@')) return cas.author;
  return cas.author?.name || cas.author?.username || cas.user?.username || '';
};

function PublicCasesPage() {
  const [cases, setCases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState({});
  const state = useCaseFilters(cases, HERE, authorOf);

  useEffect(() => {
    let current = true;
    axios.get(LISTS[HERE].url)
      .then(({ data }) => { if (current) setCases(Array.isArray(data?.cases) ? data.cases : []); })
      .catch((err) => {
        console.error('Erreur lors du chargement des cas publics:', err);
        if (current) setError('Impossible de charger les cas partagés. Recharge la page pour réessayer.');
      })
      .finally(() => { if (current) setIsLoading(false); });
    return () => { current = false; };
  }, []);

  const copy = async (id) => {
    try {
      await axios.post(`/cases/${id}/copy`);
      setCopied((prev) => ({ ...prev, [id]: true }));
    } catch (err) {
      console.error('Erreur lors de la copie du cas:', err);
      say("Le cas n'a pas pu être copié. Réessaie.", { error: true });
    }
  };

  const updateRating = (id, rating) => setCases((list) => list.map((c) => (c._id === id ? { ...c, ...rating } : c)));

  return (
    <Page>
      <ListHead
        title="Cas partagés"
        search={<SearchField label="Rechercher un cas ou un auteur" value={state.search} onChange={state.setSearch} />}
        filters={<CaseFilters state={state} />}
        count={!isLoading && !error && plural(state.filtered.length, 'cas', 'cas')}
      />

      {isLoading ? <LoadingSpinner /> : error ? <Notice error>{error}</Notice> : state.filtered.length === 0 ? (
        <Notice title="Aucun cas">
          {state.isFiltering
            ? 'Aucun cas ne correspond. Retire un filtre ou raccourcis la recherche.'
            : "Personne n'a encore partagé de cas."}
        </Notice>
      ) : (
        <>
          <Sheet $size={state.size}>
            {state.shown.map((cas) => (
              <CaseTile key={cas._id} cas={cas} title={state.titleOf(cas)} shared={false}>
                <p>{[authorOf(cas) && `Par ${authorOf(cas)}`, Number(cas.views) > 0 && plural(Number(cas.views), 'vue')].filter(Boolean).join(', ')}</p>
                <TileActions>
                  <QuietButton onClick={() => copy(cas._id)} disabled={copied[cas._id]}>{copied[cas._id] ? 'Ajouté à mes cas' : 'Copier dans mes cas'}</QuietButton>
                  <RatingStars
                    itemId={cas._id}
                    itemType="case"
                    averageRating={Number(cas.averageRating) || 0}
                    ratingsCount={Number(cas.ratingsCount) || 0}
                    userRating={cas.userRating || null}
                    onRatingUpdate={(rating) => updateRating(cas._id, rating)}
                  />
                </TileActions>
              </CaseTile>
            ))}
          </Sheet>
          <Pager page={state.page} total={state.totalPages} onChange={state.setPage} />
        </>
      )}
    </Page>
  );
}

export default PublicCasesPage;
