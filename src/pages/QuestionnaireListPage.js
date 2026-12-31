// « Mes questionnaires » : ouvrir vite un compte rendu type, et gérer les siens.
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import axios from '../utils/axiosConfig';
import { ask, say } from '../components/shared/Dialogs';
import LoadingSpinner from '../components/LoadingSpinner';
import QuestionnaireRow from '../components/QuestionnaireRow';
import QuestionnaireFilters, { useQuestionnaireFilters } from '../components/QuestionnaireFilters';
import TagEditor from '../components/shared/TagEditor';
import { sectionTitle } from '../components/shared/designSystem';
import {
  ActionLink, ListHead, MoreMenu, Notice, Page, Pager, QuietLink, Rows, SearchField, plural,
} from '../components/shared/Page';

const VIDEOS = [
  { id: 'h525ujn4jBc', title: 'Créer et remplir un questionnaire' },
  { id: 'oIC9UXnVnOk', title: 'Aller plus loin avec les questionnaires' },
];

const Help = styled.section`
  margin-top: 4rem;
  h2 { ${sectionTitle} }
`;

const Video = styled.details`
  summary { margin: 0 -12px; padding: 0.7rem 12px; border-radius: ${({ theme }) => theme.radii.md}; cursor: pointer; font-weight: 600; &:hover { background: ${({ theme }) => theme.hover}; } }
  iframe { display: block; width: 100%; max-width: 720px; aspect-ratio: 16 / 9; border: 0; margin: 0.4rem 0 1.25rem; border-radius: ${({ theme }) => theme.radii.xl}; background: ${({ theme }) => theme.film}; }
`;

// La vidéo n'est chargée qu'à l'ouverture.
function VideoItem({ id, title }) {
  const [open, setOpen] = useState(false);
  return (
    <Video onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open && <iframe src={`https://www.youtube.com/embed/${id}`} title={title} allow="encrypted-media; picture-in-picture" allowFullScreen />}
    </Video>
  );
}

function QuestionnaireListPage() {
  const [questionnaires, setQuestionnaires] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const state = useQuestionnaireFilters(questionnaires);
  const [tagging, setTagging] = useState(null); // le questionnaire dont on modifie les étiquettes

  const fetchQuestionnaires = useCallback(async (nextPage = 1) => {
    setIsLoading(true);
    setError('');
    try {
      const { data } = await axios.get('/questionnaires/my', { params: { page: nextPage, limit: 100 } });
      setQuestionnaires(Array.isArray(data?.questionnaires) ? data.questionnaires : []);
      setPage(nextPage);
      setTotalPages(data?.totalPages || 0);
    } catch (err) {
      console.error('Erreur lors de la récupération des questionnaires:', err);
      setQuestionnaires([]);
      setError('Impossible de charger tes questionnaires. Recharge la page pour réessayer.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { fetchQuestionnaires(1); }, [fetchQuestionnaires]);

  const patch = (id, changes) => setQuestionnaires((list) => list.map((q) => (q._id === id ? { ...q, ...changes } : q)));

  const attempt = async (action, message) => {
    try { await action(); } catch (err) { console.error(message, err); say(message, { error: true }); }
  };

  const addTag = (id, tag) => attempt(async () => {
    const { data } = await axios.post(`/questionnaires/${id}/tags`, { tag });
    patch(id, { tags: data.tags });
  }, "L'étiquette n'a pas pu être ajoutée.");

  const removeTag = (id, tag) => attempt(async () => {
    const { data } = await axios.delete(`/questionnaires/${id}/tags/${encodeURIComponent(tag)}`);
    patch(id, { tags: data.tags });
  }, "L'étiquette n'a pas pu être retirée.");

  const toggleVisibility = (id) => attempt(async () => {
    const { data } = await axios.patch(`/questionnaires/${id}/togglePublic`);
    patch(id, { public: data.public });
  }, "La visibilité n'a pas pu être modifiée.");

  const duplicate = (id) => attempt(async () => {
    const { data } = await axios.post(`/questionnaires/${id}/duplicate`);
    setQuestionnaires((list) => [data, ...list]);
    window.scrollTo({ top: 0 });
  }, "Le questionnaire n'a pas pu être dupliqué.");

  const remove = async (questionnaire) => {
    if (!await ask({ title: `Supprimer « ${questionnaire.title} » ?`, text: 'Ses phrases et ses fiches seront perdues aussi.', confirm: 'Supprimer', danger: true })) return;
    attempt(async () => {
      await axios.delete(`/questionnaires/${questionnaire._id}`);
      setQuestionnaires((list) => list.filter((q) => q._id !== questionnaire._id));
    }, "Le questionnaire n'a pas pu être supprimé.");
  };

  return (
    <Page>
      <ListHead
        title="Mes questionnaires"
        search={<SearchField label="Rechercher un questionnaire" value={state.search} onChange={state.setSearch} />}
        action={<ActionLink to="/create">Créer un questionnaire</ActionLink>}
        filters={<QuestionnaireFilters state={state} />}
        count={!isLoading && !error && plural(state.filtered.length, 'questionnaire')}
      />

      {isLoading ? <LoadingSpinner /> : error ? <Notice error>{error}</Notice> : state.filtered.length === 0 ? (
        <Notice title="Aucun questionnaire">
          {state.isFiltering
            ? 'Aucun ne réunit tous ces critères. Retire un filtre ou raccourcis la recherche.'
            : "Tu n'as pas encore créé de questionnaire."}
        </Notice>
      ) : (
        <>
          <Rows>
            {state.filtered.map((q) => (
              <QuestionnaireRow
                key={q._id}
                questionnaire={q}
                details={[q.public ? 'Public' : 'Privé']}
                tags={tagging === q._id && <TagEditor tags={q.tags} onAdd={(tag) => addTag(q._id, tag)} onRemove={(tag) => removeTag(q._id, tag)} onDone={() => setTagging(null)} />}
              >
                <QuietLink to={`/edit/${q._id}`}>Modifier</QuietLink>
                <MoreMenu label={`Plus d'actions : ${q.title}`}>
                  <Link to={`/cr/${q._id}`}>Rédiger les phrases du compte rendu</Link>
                  <button type="button" onClick={() => setTagging(q._id)}>Modifier les étiquettes</button>
                  <button type="button" onClick={() => duplicate(q._id)}>Dupliquer</button>
                  <button type="button" onClick={() => toggleVisibility(q._id)}>{q.public ? 'Rendre privé' : 'Rendre public'}</button>
                  <button type="button" className="danger" onClick={() => remove(q)}>Supprimer</button>
                </MoreMenu>
              </QuestionnaireRow>
            ))}
          </Rows>
          <Pager page={page} total={totalPages} onChange={fetchQuestionnaires} />
        </>
      )}

      <Help>
        <h2>Tutoriels vidéo</h2>
        {VIDEOS.map((video) => <VideoItem key={video.id} {...video} />)}
      </Help>
    </Page>
  );
}

export default QuestionnaireListPage;
