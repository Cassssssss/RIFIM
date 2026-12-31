// Questionnaires partagés par les autres utilisateurs.
import React, { useCallback, useEffect, useState } from 'react';
import axios from '../utils/axiosConfig';
import { say } from '../components/shared/Dialogs';
import LoadingSpinner from '../components/LoadingSpinner';
import RatingStars from '../components/RatingStars';
import QuestionnaireRow from '../components/QuestionnaireRow';
import QuestionnaireFilters, { useQuestionnaireFilters } from '../components/QuestionnaireFilters';
import { ListHead, Notice, Page, Pager, QuietButton, Rows, SearchField, plural } from '../components/shared/Page';

function PublicQuestionnairesPage() {
  const [questionnaires, setQuestionnaires] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState({});
  const state = useQuestionnaireFilters(questionnaires);

  const fetchQuestionnaires = useCallback(async (nextPage = 1) => {
    setIsLoading(true);
    setError('');
    try {
      const { data } = await axios.get('/questionnaires/public', { params: { page: nextPage, limit: 100 } });
      setQuestionnaires((data?.questionnaires || []).map((q) => ({
        ...q,
        averageRating: Number(q.averageRating) || 0,
        ratingsCount: Number(q.ratingsCount) || 0,
        views: q.views || q.stats?.views || 0,
        copies: q.copies || q.stats?.copies || 0,
      })));
      setPage(data?.currentPage || nextPage);
      setTotalPages(data?.totalPages || 0);
    } catch (err) {
      console.error('Erreur lors de la récupération des questionnaires publics:', err);
      setQuestionnaires([]);
      setError('Impossible de charger les questionnaires partagés. Recharge la page pour réessayer.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { fetchQuestionnaires(1); }, [fetchQuestionnaires]);

  const copy = async (id) => {
    try {
      await axios.post(`/questionnaires/${id}/copy`);
      setCopied((prev) => ({ ...prev, [id]: true }));
    } catch (err) {
      console.error("Erreur lors de l'ajout du questionnaire:", err);
      say("Le questionnaire n'a pas pu être copié. Réessaie.", { error: true });
    }
  };

  const updateRating = (id, rating) => setQuestionnaires((list) => list.map((q) => (q._id === id ? { ...q, ...rating } : q)));

  return (
    <Page>
      <ListHead
        title="Questionnaires partagés"
        search={<SearchField label="Rechercher un questionnaire" value={state.search} onChange={state.setSearch} />}
        filters={<QuestionnaireFilters state={state} />}
        count={!isLoading && !error && plural(state.filtered.length, 'questionnaire')}
      />

      {isLoading ? <LoadingSpinner /> : error ? <Notice error>{error}</Notice> : state.filtered.length === 0 ? (
        <Notice title="Aucun questionnaire">
          {state.isFiltering
            ? 'Aucun ne réunit tous ces critères. Retire un filtre ou raccourcis la recherche.'
            : "Personne n'a encore partagé de questionnaire."}
        </Notice>
      ) : (
        <>
          <Rows>
            {state.filtered.map((q) => (
              <QuestionnaireRow
                key={q._id}
                questionnaire={q}
                details={[`Par ${q.user?.username || 'un utilisateur'}`, q.views > 0 && plural(q.views, 'vue')]}
                below={(
                  <RatingStars
                    itemId={q._id}
                    itemType="questionnaire"
                    averageRating={q.averageRating}
                    ratingsCount={q.ratingsCount}
                    userRating={q.userRating}
                    onRatingUpdate={(rating) => updateRating(q._id, rating)}
                  />
                )}
              >
                <QuietButton onClick={() => copy(q._id)} disabled={copied[q._id]}>
                  {copied[q._id] ? 'Copié' : 'Copier chez moi'}
                </QuietButton>
              </QuestionnaireRow>
            ))}
          </Rows>
          <Pager page={page} total={totalPages} onChange={fetchQuestionnaires} />
        </>
      )}
    </Page>
  );
}

export default PublicQuestionnairesPage;
