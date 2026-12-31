// « Mes cas » : la planche personnelle. Les diagnostics sont masqués au départ,
// pour pouvoir se tester.
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { Pencil } from 'lucide-react';
import axios from '../utils/axiosConfig';
import { LISTS, caseName } from '../utils/caseList';
import LoadingSpinner from '../components/LoadingSpinner';
import CaseEditor from '../components/CaseEditor';
import CaseFilters, { useCaseFilters } from '../components/CaseFilters';
import { CaseTile, Sheet } from '../components/CaseSheet';
import { ActionLink, ListHead, Notice, Page, Pager, QuietButton, SearchField, plural } from '../components/shared/Page';
import { iconControl } from '../components/shared/designSystem';

const HERE = '/cases-list';

const Edit = styled(QuietButton)`
  ${iconControl}
  margin: -0.35rem -0.35rem -0.35rem auto;
  svg { width: 16px; height: 16px; }
`;

function CasesListPage() {
  const [cases, setCases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [params, setParams] = useSearchParams();
  const state = useCaseFilters(cases, HERE);

  useEffect(() => {
    let current = true;
    axios.get(LISTS[HERE].url)
      .then(({ data }) => { if (current) setCases(Array.isArray(data?.cases) ? data.cases : []); })
      .catch((err) => {
        console.error('Erreur lors du chargement des cas:', err);
        if (current) setError('Impossible de charger tes cas. Recharge la page pour réessayer.');
      })
      .finally(() => { if (current) setIsLoading(false); });
    return () => { current = false; };
  }, []);

  // L'adresse dit quel cas est en cours de modification : le viewer peut ainsi y envoyer directement.
  const edited = cases.find((cas) => cas._id === params.get('modifier'));
  const edit = (id) => setParams(id ? { modifier: id } : {}, { replace: true });

  return (
    <Page>
      <ListHead
        title="Mes cas"
        search={<SearchField label="Rechercher un cas" value={state.search} onChange={state.setSearch} />}
        action={<ActionLink to="/cases">Importer un cas</ActionLink>}
        filters={<CaseFilters state={state} />}
        count={!isLoading && !error && plural(state.filtered.length, 'cas', 'cas')}
      />

      {isLoading ? <LoadingSpinner /> : error ? <Notice error>{error}</Notice> : state.filtered.length === 0 ? (
        <Notice title="Aucun cas">
          {state.isFiltering
            ? 'Aucun cas ne correspond. Retire un filtre ou raccourcis la recherche.'
            : "Tu n'as pas encore de cas. Importe une première série d'images pour commencer."}
        </Notice>
      ) : (
        <>
          <Sheet $size={state.size}>
            {state.shown.map((cas) => (
              <CaseTile
                key={cas._id}
                cas={cas}
                title={state.titleOf(cas)}
                action={<Edit aria-label={`Modifier : ${caseName(cas)}`} title="Modifier" onClick={() => edit(cas._id)}><Pencil /></Edit>}
              />
            ))}
          </Sheet>
          <Pager page={state.page} total={state.totalPages} onChange={state.setPage} />
        </>
      )}

      {edited && (
        <CaseEditor
          key={edited._id}
          cas={edited}
          onClose={() => edit(null)}
          onSaved={(changes) => { setCases((list) => list.map((c) => (c._id === edited._id ? { ...c, ...changes } : c))); edit(null); }}
        />
      )}
    </Page>
  );
}

export default CasesListPage;
