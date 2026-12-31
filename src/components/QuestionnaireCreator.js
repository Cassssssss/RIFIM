import { control, dialog, field, iconControl, linkControl, overlay, pageHeading, pageLayout, pageTitle, primaryControl, quietControl, segmented, stickyBar } from './shared/designSystem';
import React, { useState, useEffect, useCallback, memo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { ChevronDown, ChevronUp, Trash2, Copy, Camera, ImagePlus, FilePlus, ListPlus, ArrowUp, ArrowDown, Undo2, Redo2, Plus } from 'lucide-react';
import axios from '../utils/axiosConfig';
import QuestionnairePreview from './QuestionnairePreview';
import LinkEditor from './LinkEditor';
import ImageMapEditor from './ImageMapEditor';
import useHistory, { KEYS, changedPath } from '../utils/useHistory';
import useUnsaved from '../utils/unsaved';
import { ask, say } from './shared/Dialogs';
import ErrorMessage from './ErrorMessage';
import { afterRemoval, afterSwap, renumberKeys, withoutOption } from '../utils/renumber';

// ==================== STYLED COMPONENTS MODERNISÉS COMPACTS ====================

const ModernCreatorWrapper = styled.div`
  ${pageLayout}
`;

const Head = styled.header`
  ${pageHeading}
  h1 { ${pageTitle} margin-right: auto; }
`;

const ModernCreatorCard = styled.div`
  min-width: 0;
`;

const ModernQuestionCard = styled.div`
  scroll-margin: 0 0 80px;
  padding: ${({ $depth }) => ($depth > 1 ? '0.35rem 0' : '1.25rem 0 1.35rem')};
  border-top: ${({ $depth, theme }) => ($depth > 1 ? '0' : `1px solid ${theme.border}`)};
`;

const ModernQuestionHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.5rem;
  > input { flex: 1 1 16rem; font-weight: 600; }
  /* Sur téléphone : les commandes sur une ligne, la question en dessous sur toute la largeur. */
  @media (max-width: 767px) {
    gap: 0.35rem 0;
    > input { order: 1; flex-basis: 100%; }
  }
`;

const ModernQuestionContent = styled.div`
  padding: 0.75rem 0 0;
  @media (min-width: 768px) { padding-left: ${({ $depth }) => ($depth > 1 ? '0' : '7.25rem')}; }
`;

// Type de réponse, page et rappel : les réglages d'une question, sur une ligne.
const Settings = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.1rem;
  margin-bottom: 0.85rem;
  color: ${({ theme }) => theme.textSecondary};
  > label { display: inline-flex; align-items: center; gap: 0.5rem; }
  > label > input[type='checkbox'] { width: 17px; height: 17px; margin: 0; }
  > label > input[type='number'] { width: 68px; padding-right: 0.4rem; }
  > label > input[type='text'] { width: 170px; }
  select { width: auto; }
`;

const ModernInput = styled.input`
  ${field}
  user-select: text;
`;

const ModernTitleInput = styled(ModernInput)`
  min-height: 54px;
  font-size: 1.25rem;
  font-weight: 600;
  margin-bottom: 1.5rem;
`;

const ModernTextarea = styled.textarea`
  ${field}
  min-height: 80px;
  resize: vertical;
  user-select: text;
`;

const ModernSelect = styled.select`
  ${field}
  max-width: 16rem;
`;

const CompactButton = styled.button`
  ${primaryControl}
`;

const CompactSuccessButton = styled(CompactButton)`
  ${primaryControl}
`;

const CompactSecondaryButton = styled(CompactButton)`
  ${control}
`;

const CompactIconButton = styled.button`
  ${quietControl}
  ${iconControl}
  svg { width: 18px; height: 18px; stroke-width: 1.8; }
  ${({ variant, theme }) => variant === 'danger' && `&&:hover { background: ${theme.errorLight}; color: ${theme.error}; }`}
`;

const Chip = styled.span`
  display: inline-flex;
  align-items: center;
  border-radius: ${({ theme }) => theme.radii.button};
  background: ${({ theme }) => theme.segment};
  > button:first-child { min-height: 34px; padding: 0.1rem 0.2rem 0.1rem 0.7rem; background: none; }
  > button:last-child { min-width: 28px; min-height: 28px; margin-right: 3px; }
`;

// Une fiche attachée : son titre l'ouvre, la corbeille la supprime.
const SheetChip = ({ title, onEdit, onDelete }) => (
  <Chip>
    <CompactSecondaryButton type="button" onClick={onEdit} title={`Modifier : ${title}`}>{title}</CompactSecondaryButton>
    <CompactIconButton type="button" variant="danger" onClick={onDelete} title="Supprimer la fiche" aria-label={`Supprimer la fiche ${title}`}><Trash2 /></CompactIconButton>
  </Chip>
);

const CompactButtonGroup = styled.div`
  ${stickyBar}
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
`;

const MoveButtonGroup = styled.div`
  display: flex;
`;

const Travel = styled.div`
  display: flex;
  margin-left: auto;
`;

const AddButton = styled.button.attrs({ type: 'button' })`
  ${linkControl}
  .short { display: none; }
  @media (max-width: 767px) { .long { display: none; } .short { display: inline-block; } }
`;

const Modes = styled.div`${segmented}`;

const Overlay = styled.div`${overlay}`;

const Dialog = styled.div`
  ${dialog}
  width: 30rem;
  h3 { margin: 0 0 0.75rem; font-size: 1.25rem; }
  p { margin: 0 0 1.25rem; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 1rem; }
`;

const CompactOptionContainer = styled.div`
  padding: 0.2rem 0;
`;

const OptionLine = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  > input { flex: 1; }
  @media (max-width: 767px) {
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0;
    margin-bottom: 0.4rem;
    > input { flex: 1 0 100%; }
  }
`;

const CompactImageUpload = styled.div`
  display: inline-flex;
  align-items: center;
`;

const SubQuestionWrapper = styled.div`
  margin: 0.35rem 0 0.75rem;
  padding: 0.6rem 1rem;
  border-radius: ${({ theme }) => theme.radii.xl};
  background: ${({ theme }) => theme.backgroundSecondary};
`;

const OptionCard = styled.div`
  margin: 0;
  scroll-margin: 24px 0 96px;
`;

// ==================== COMPOSANT IMAGE UPLOAD INTÉGRÉ ====================

const ImageUploadComponent = memo(({ onImageUpload, currentImage, id, onAddCaption, caption, questionnaireTitle }) => {
  const [showPreview, setShowPreview] = useState(false);
  const [showCaptionModal, setShowCaptionModal] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      setUploading(true);
      try {
        await onImageUpload(file, id, questionnaireTitle);
      } catch (error) {
        console.error('Erreur lors du téléchargement de l\'image:', error);
      } finally {
        setUploading(false);
      }
    }
  };

  return (
    <CompactImageUpload>
      <input
        type="file"
        accept="image/*"
        onChange={handleImageChange}
        className="hidden"
        id={`image-upload-${id}`}
        disabled={uploading}
      />
      <label htmlFor={`image-upload-${id}`} title={currentImage ? "Changer l'image" : 'Ajouter une image'} style={{ cursor: 'pointer' }}>
        <CompactIconButton as="span" variant="secondary">
          {currentImage ? <Camera /> : <ImagePlus />}
        </CompactIconButton>
      </label>

      {uploading && <span>Envoi…</span>}

      {currentImage && (
        <div
          style={{ position: 'relative' }}
          onMouseEnter={() => setShowPreview(true)}
          onMouseLeave={() => setShowPreview(false)}
        >
          <CompactIconButton
            variant="secondary"
            onClick={() => setShowCaptionModal(true)}
          >
            <Camera />
          </CompactIconButton>

          {showPreview && (
            <div style={{
              position: 'absolute',
              top: '100%',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 10,
              padding: '6px',
              borderRadius: '12px',
              backgroundColor: '#000',
              color: '#fff'
            }}>
              <img
                src={currentImage}
                alt="Preview"
                style={{ maxWidth: '150px', maxHeight: '100px', objectFit: 'contain' }}
              />
              {caption && <p style={{ margin: '4px 0 0' }}>{caption}</p>}
            </div>
          )}
        </div>
      )}

      {showCaptionModal && (
        <Overlay>
          <Dialog role="dialog" aria-modal="true" aria-label="Légende de l'image">
            <h3>Légende de l'image</h3>
            <ModernTextarea
              value={caption || ''}
              onChange={(e) => onAddCaption(id, e.target.value)}
              aria-label="Légende de l'image"
            />
            <div className="actions">
              <CompactButton onClick={() => setShowCaptionModal(false)}>
                Fermer
              </CompactButton>
            </div>
          </Dialog>
        </Overlay>
      )}
    </CompactImageUpload>
  );
});

// ==================== COMPOSANT PRINCIPAL ====================

const EMPTY = {
  title: '',
  questions: [],
  selectedOptions: {},
  crData: { crTexts: {}, freeTexts: {} },
  links: {},
  pageTitles: {}
};

// Un identifiant différent même pour les éléments créés dans la même milliseconde.
let created = 0;
const newId = () => { created += 1; return `${Date.now()}-${created}`; };

// Champs qui changent à chaque lettre ou à chaque pixel : une seule action à annuler.
const CONTINUOUS = ['text', 'page', 'image', 'questionImage'];

const QuestionnaireCreator = () => {
  const [showPreview, setShowPreview] = useState(false);
  const { id } = useParams();
  const navigate = useNavigate();

  const [expandedQuestions, setExpandedQuestions] = useState({});
  const [showLinkEditor, setShowLinkEditor] = useState(false);
  const [currentEditingElement, setCurrentEditingElement] = useState({ elementId: null, linkIndex: null });
  const [missing, setMissing] = useState(false);

  // Toute modification passe par l'historique : Cmd+Z ou Ctrl+Z l'annule. Les fiches
  // sont en plus enregistrées aussitôt sur le serveur.
  const history = useHistory(EMPTY, { enabled: !showLinkEditor });
  const { value: questionnaire, set: setQuestionnaire, reset: resetQuestionnaire, jump } = history;
  const leaveFreely = useUnsaved(history.dirty);

  // Après un retour, on montre l'endroit modifié s'il est hors de l'écran.
  useEffect(() => {
    if (!jump) return;
    const path = changedPath(jump.from.questions, questionnaire.questions);
    for (; path.length; path.pop()) {
      const place = document.querySelector(`[data-path="${path.join('-')}"]`);
      if (place) { place.scrollIntoView({ block: 'nearest' }); return; }
    }
  }, [jump, questionnaire.questions]);

  // Chargement des données si en mode édition
  useEffect(() => {
    if (id) {
      const fetchQuestionnaire = async () => {
        try {
          const response = await axios.get(`/questionnaires/${id}`);
          const data = response.data;
          resetQuestionnaire({
            title: data.title || '',
            questions: data.questions || [],
            selectedOptions: data.selectedOptions || {},
            crData: data.crData || { crTexts: {}, freeTexts: {} },
            links: data.links || {},
            pageTitles: data.pageTitles || {}
          });
        } catch (error) {
          console.error('Erreur lors du chargement:', error);
          setMissing(true); // surtout pas un formulaire vide : l'enregistrer effacerait tout
        }
      };
      fetchQuestionnaire();
    }
  }, [id, resetQuestionnaire]);

  // Fonctions de gestion des questions
  const updateQuestionnaire = useCallback((field, value) => {
    setQuestionnaire(prev => ({
      ...prev,
      [field]: value
    }), field);
  }, [setQuestionnaire]);

  // Fonction pour déplacer une question vers le haut ou le bas
  const moveQuestion = useCallback((path, direction) => {
    setQuestionnaire(prev => {
      const newQuestions = JSON.parse(JSON.stringify(prev.questions));

      const getParentArray = (questions, questionPath) => {
        let current = questions;
        for (let i = 0; i < questionPath.length - 1; i++) {
          const pathPart = questionPath[i];
          if (pathPart === 'options' || pathPart === 'subQuestions') {
            current = current[pathPart];
          } else {
            current = current[pathPart];
          }
        }
        return current;
      };

      const parentArray = getParentArray(newQuestions, path);
      const currentIndex = path[path.length - 1];
      const newIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;

      // Vérifier si le déplacement est valide
      if (newIndex >= 0 && newIndex < parentArray.length) {
        // Échanger les éléments
        const temp = parentArray[currentIndex];
        parentArray[currentIndex] = parentArray[newIndex];
        parentArray[newIndex] = temp;
        return { ...prev, questions: newQuestions, links: renumberKeys(prev.links, path.slice(0, -1), afterSwap(currentIndex, newIndex)) };
      }

      return prev;
    });
  }, [setQuestionnaire]);

  const toggleQuestion = useCallback((path) => {
    setExpandedQuestions(prev => {
      const key = path.join('-');
      return { ...prev, [key]: !prev[key] };
    });
  }, []);

  const updateQuestion = useCallback((path, field, value) => {
    setQuestionnaire(prev => {
      const updatedQuestions = JSON.parse(JSON.stringify(prev.questions));
      let current = updatedQuestions;
      for (let i = 0; i < path.length - 1; i++) {
        if (path[i] === 'options' || path[i] === 'subQuestions') {
          current = current[path[i]];
        } else {
          current = current[path[i]];
        }
      }
      if (typeof value === 'function') {
        current[path[path.length - 1]][field] = value(current[path[path.length - 1]][field]);
      } else {
        current[path[path.length - 1]][field] = value;
      }
      return { ...prev, questions: updatedQuestions };
    }, CONTINUOUS.includes(field) ? `${path.join('-')}/${field}` : undefined);
  }, [setQuestionnaire]);

  const handleQuestionImageUpload = useCallback(async (e, path) => {
    const file = e.target.files[0];
    if (file) {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('questionnaireTitle', questionnaire.title);

      try {
        const response = await axios.post('/upload-image', formData, {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        });

        let currentQuestion = questionnaire.questions;
        for (let i = 0; i < path.length - 1; i++) {
          currentQuestion = currentQuestion[path[i]];
        }
        currentQuestion = currentQuestion[path[path.length - 1]];

        updateQuestion(path, 'questionImage', {
          src: response.data.imageUrl,
          areas: currentQuestion?.questionImage?.areas || []
        });
      } catch (error) {
        console.error('Erreur lors du téléchargement de l\'image:', error);
      }
    }
  }, [questionnaire, updateQuestion]);

  const handleImageUpload = useCallback(async (file, elementId, questionnaireTitle) => {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('questionnaireTitle', questionnaireTitle);

    try {
      const response = await axios.post('/upload-image', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      const path = elementId.split('-');
      updateQuestion(path, 'image', { src: response.data.imageUrl, caption: '' });
    } catch (error) {
      console.error('Erreur lors du téléchargement de l\'image:', error);
    }
  }, [updateQuestion]);

  const handleAddCaption = useCallback((elementId, caption) => {
    const path = elementId.split('-');
    updateQuestion(path, 'image', prevImage => ({ ...prevImage, caption: caption }));
  }, [updateQuestion]);

  const duplicateQuestion = useCallback((question) => {
    const deepCopy = JSON.parse(JSON.stringify(question));
    const updateIds = (q) => {
      q.id = newId();
      if (q.options) {
        q.options.forEach(option => {
          option.id = newId();
          if (option.subQuestions) {
            option.subQuestions.forEach(updateIds);
          }
        });
      }
    };
    updateIds(deepCopy);
    return deepCopy;
  }, []);

  const addQuestion = useCallback((path = [], duplicatedQuestion = null) => {
    const newQuestion = duplicatedQuestion || {
      id: Date.now().toString(),
      text: '',
      type: 'single',
      options: []
    };

    setQuestionnaire(prev => {
      const updatedQuestions = JSON.parse(JSON.stringify(prev.questions));

      const addRecursive = (questions, currentPath) => {
        if (currentPath.length === 0) {
          questions.push(newQuestion);
          return questions;
        }

        const [index, ...restPath] = currentPath;

        if (restPath[0] === 'options') {
          if (!questions[index].options) {
            questions[index].options = [];
          }
          questions[index].options = addRecursive(questions[index].options, restPath.slice(1));
        } else if (restPath[0] === 'subQuestions') {
          if (!questions[index].subQuestions) {
            questions[index].subQuestions = [];
          }
          questions[index].subQuestions = addRecursive(questions[index].subQuestions, restPath.slice(1));
        }

        return questions;
      };

      return { ...prev, questions: addRecursive(updatedQuestions, path) };
    });
  }, [setQuestionnaire]);

  const addOption = useCallback((path) => {
    setQuestionnaire(prev => {
      const updatedQuestions = JSON.parse(JSON.stringify(prev.questions));
      let current = updatedQuestions;
      for (let i = 0; i < path.length; i++) {
        if (path[i] === 'options' || path[i] === 'subQuestions') {
          current = current[path[i]];
        } else {
          current = current[path[i]];
        }
      }
      if (!current.options) {
        current.options = [];
      }
      current.options.push({ id: Date.now().toString(), text: '', subQuestions: [] });
      return { ...prev, questions: updatedQuestions };
    });
  }, [setQuestionnaire]);

  const deleteQuestion = useCallback((path) => {
    setQuestionnaire(prev => {
      const updatedQuestions = JSON.parse(JSON.stringify(prev.questions));
      const parentPath = path.slice(0, -1);
      const index = path[path.length - 1];

      if (parentPath.length === 0) {
        updatedQuestions.splice(index, 1);
      } else {
        let current = updatedQuestions;
        for (let i = 0; i < parentPath.length; i++) {
          if (parentPath[i] === 'options' || parentPath[i] === 'subQuestions') {
            current = current[parentPath[i]];
          } else {
            current = current[parentPath[i]];
          }
        }
        current.splice(index, 1);
      }

      return { ...prev, questions: updatedQuestions, links: renumberKeys(prev.links, parentPath, afterRemoval(index)) };
    });
  }, [setQuestionnaire]);

  const deleteOption = useCallback((path, questionId) => {
    setQuestionnaire(prev => {
      const updatedQuestions = JSON.parse(JSON.stringify(prev.questions));
      const parentPath = path.slice(0, -1);
      const index = path[path.length - 1];
      let current = updatedQuestions;
      for (let i = 0; i < parentPath.length; i++) {
        if (parentPath[i] === 'options' || parentPath[i] === 'subQuestions') {
          current = current[parentPath[i]];
        } else {
          current = current[parentPath[i]];
        }
      }
      current.splice(index, 1);
      return withoutOption({ ...prev, questions: updatedQuestions }, questionId, path);
    });
  }, [setQuestionnaire]);

  // ✅ FONCTION handleSave CORRIGÉE - NE PAS REDIRIGER LORS DE LA CRÉATION
  const handleSave = useCallback(async () => {
    try {
      if (!questionnaire.title) {
        say('Donne un titre au questionnaire pour l’enregistrer.', { error: true });
        return;
      }

      // Seulement ce qui se modifie ici. Étiquettes, partage, notes, vues et questions
      // masquées se règlent ailleurs : les envoyer remettrait à zéro ceux du serveur.
      const dataToSave = {
        title: questionnaire.title,
        questions: questionnaire.questions.map(question => ({
          ...question,
          page: question.page || 1,
          type: question.type || 'single',
          text: question.text || '',
          id: question.id || Date.now().toString(),
          // S'assurer que les options existent
          options: question.options || []
        })),

        selectedOptions: questionnaire.selectedOptions || {},
        crData: {
          crTexts: questionnaire.crData?.crTexts || {},
          freeTexts: questionnaire.crData?.freeTexts || {}
        },

        pageTitles: (() => {
          const titles = questionnaire.pageTitles;
          if (!titles) return {};
          if (typeof titles === 'string') {
            try {
              return JSON.parse(titles);
            } catch {
              return {};
            }
          }
          if (typeof titles === 'object' && !Array.isArray(titles)) return titles;
          return {};
        })(),

        links: (() => {
          const { links } = questionnaire;
          if (!links) return {};
          if (typeof links === 'string') {
            try {
              return JSON.parse(links);
            } catch {
              return {};
            }
          }
          if (typeof links === 'object' && !Array.isArray(links)) return links;
          return {};
        })()
      };

      if (id) {
        // MISE À JOUR d'un questionnaire existant
        await axios.put(`/questionnaires/${id}`, dataToSave);
        say('Questionnaire enregistré.');
        leaveFreely();
        navigate('/questionnaires'); // Rediriger vers la liste après mise à jour

      } else {
        await axios.post('/questionnaires', dataToSave);
        say('Questionnaire créé.');
        leaveFreely();
        navigate('/questionnaires');
      }
    } catch (error) {
      console.error("Erreur lors de l'enregistrement:", error);
      // La session expirée et la panne du serveur ont déjà leur message.
      if (![401, 500].includes(error.response?.status)) say(error.response?.data?.message || "Le questionnaire n'a pas pu être enregistré. Vérifie ta connexion.", { error: true });
    }
  }, [questionnaire, id, navigate, leaveFreely]);

  const handleFreeTextChange = useCallback((questionId, value) => {
    setQuestionnaire(prev => ({
      ...prev,
      crData: {
        ...prev.crData,
        freeTexts: {
          ...(prev.crData?.freeTexts || {}),
          [questionId]: value
        }
      }
    }), `reponse/${questionId}`, { saved: true });
  }, [setQuestionnaire]);

  const handleOptionChange = useCallback((questionId, optionIndex, questionType) => {
    setQuestionnaire(prev => {
      const updatedQuestionnaire = JSON.parse(JSON.stringify(prev));
      if (!updatedQuestionnaire.selectedOptions) {
        updatedQuestionnaire.selectedOptions = {};
      }
      if (!updatedQuestionnaire.selectedOptions[questionId]) {
        updatedQuestionnaire.selectedOptions[questionId] = [];
      }

      if (questionType === 'single') {
        updatedQuestionnaire.selectedOptions[questionId] = [optionIndex];
      } else if (questionType === 'multiple') {
        const index = updatedQuestionnaire.selectedOptions[questionId].indexOf(optionIndex);
        if (index > -1) {
          updatedQuestionnaire.selectedOptions[questionId] = updatedQuestionnaire.selectedOptions[questionId].filter(i => i !== optionIndex);
        } else {
          updatedQuestionnaire.selectedOptions[questionId].push(optionIndex);
        }
      }

      return updatedQuestionnaire;
    });
  }, [setQuestionnaire]);

  // Gestion des liens
  const handleOpenLinkEditor = useCallback((elementId, linkIndex) => {
    if (!id) {
      say("Enregistre d'abord le questionnaire pour ajouter une fiche.", { error: true });
      return;
    }
    setCurrentEditingElement({ elementId, linkIndex });
    setShowLinkEditor(true);
  }, [id]);

  // Le serveur d'abord : l'écran ne montre que ce qui est vraiment enregistré.
  const handleSaveLink = useCallback(async (elementId, content, linkIndex, title) => {
    try {
      const { data } = await axios.post(`/questionnaires/${id}/links`, { elementId, content, linkIndex, title });
      setQuestionnaire((prev) => ({ ...prev, links: { ...prev.links, [elementId]: data.links } }), undefined, { saved: true });
      return true;
    } catch (error) {
      console.error('Erreur lors de la sauvegarde de la fiche:', error);
      say("La fiche n'a pas pu être enregistrée.", { error: true });
      return false;
    }
  }, [id, setQuestionnaire]);

  const handleDeleteLink = useCallback(async (elementId, linkIndex) => {
    if (!await ask({ title: 'Supprimer cette fiche ?', text: 'Son contenu sera perdu, sans retour possible.', confirm: 'Supprimer la fiche', danger: true })) return;
    try {
      const { data } = await axios.delete(`/questionnaires/${id}/links/${elementId}/${linkIndex}`);
      setQuestionnaire((prev) => ({ ...prev, links: { ...prev.links, [elementId]: data.links } }), undefined, { saved: true });
    } catch (error) {
      console.error('Erreur lors de la suppression de la fiche:', error);
      say("La fiche n'a pas pu être supprimée.", { error: true });
    }
  }, [id, setQuestionnaire]);

  // Fonction pour déterminer si les boutons de déplacement doivent être actifs
  const canMoveUp = useCallback((path) => {
    const currentIndex = path[path.length - 1];
    return currentIndex > 0;
  }, []);

  const canMoveDown = useCallback((path) => {
    const currentIndex = path[path.length - 1];

    // Obtenir la longueur du tableau parent
    let parentArray = questionnaire.questions;
    for (let i = 0; i < path.length - 1; i++) {
      const pathPart = path[i];
      if (pathPart === 'options' || pathPart === 'subQuestions') {
        parentArray = parentArray[pathPart];
      } else {
        parentArray = parentArray[pathPart];
      }
    }

    return currentIndex < parentArray.length - 1;
  }, [questionnaire.questions]);

  // Rendu des questions
  const renderQuestion = useCallback((question, path) => {
    const isExpanded = expandedQuestions[path.join('-')] ?? true;
    const questionId = path.join('-');
    const depth = path.length;
    const links = questionnaire.links[questionId] || [];

    return (
      <ModernQuestionCard key={question.id || questionId} $depth={depth} data-path={questionId}>
        <ModernQuestionHeader>
          {/* Boutons de déplacement */}
          <MoveButtonGroup>
            <CompactIconButton
              variant="move"
              onClick={() => moveQuestion(path, 'up')}
              disabled={!canMoveUp(path)}
              title="Déplacer vers le haut"
            >
              <ArrowUp />
            </CompactIconButton>
            <CompactIconButton
              variant="move"
              onClick={() => moveQuestion(path, 'down')}
              disabled={!canMoveDown(path)}
              title="Déplacer vers le bas"
            >
              <ArrowDown />
            </CompactIconButton>
          </MoveButtonGroup>

          <CompactIconButton
            variant="secondary"
            onClick={() => toggleQuestion(path)}
            aria-label={isExpanded ? 'Replier' : 'Déplier'}
          >
            {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </CompactIconButton>

          <ModernInput
            value={question.text || ''}
            onChange={(e) => updateQuestion(path, 'text', e.target.value)}
            placeholder="Question"
            aria-label="Question"
          />

          {/* Images pour les questions */}
          <ImageUploadComponent
            onImageUpload={handleImageUpload}
            currentImage={question.image?.src}
            id={questionId}
            onAddCaption={handleAddCaption}
            caption={question.image?.caption}
            questionnaireTitle={questionnaire.title}
          />

          {/* Boutons des liens existants */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.25rem' }}>
            {links.map((link, index) => (
              <SheetChip key={index} title={link.title || `Fiche ${index + 1}`} onEdit={() => handleOpenLinkEditor(questionId, index)} onDelete={() => handleDeleteLink(questionId, index)} />
            ))}

            <CompactIconButton
              variant="secondary"
              onClick={() => handleOpenLinkEditor(questionId)}
              title={!id ? "Enregistre d'abord le questionnaire pour ajouter une fiche" : "Ajouter une fiche"}
              disabled={!id}
            >
              <FilePlus />
            </CompactIconButton>
          </div>

          <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.25rem' }}>
            <CompactIconButton
              variant="secondary"
              onClick={() => {
                const duplicated = duplicateQuestion(question);
                addQuestion(path.slice(0, -1), duplicated);
              }}
              title="Dupliquer"
            >
              <Copy />
            </CompactIconButton>

            <CompactIconButton
              variant="danger"
              onClick={() => deleteQuestion(path)}
              title="Supprimer"
            >
              <Trash2 />
            </CompactIconButton>
          </div>
        </ModernQuestionHeader>

        {isExpanded && (
          <ModernQuestionContent $depth={depth}>
            <Settings>
              <ModernSelect
                aria-label="Type de réponse"
                value={question.type || 'single'}
                onChange={(e) => updateQuestion(path, 'type', e.target.value)}
              >
                <option value="single">Choix unique</option>
                <option value="multiple">Choix multiple</option>
                <option value="text">Texte libre</option>
                <option value="number">Numérique</option>
                <option value="imageMap">Image interactive</option>
              </ModernSelect>
              {depth === 1 && (
                <>
                  <label>
                    Page
                    <ModernInput
                      type="number"
                      min="1"
                      value={question.page || 1}
                      onChange={(e) => updateQuestion(path, 'page', Math.max(1, parseInt(e.target.value) || 1))}
                    />
                  </label>
                  <label>
                    Nom de la page
                    <ModernInput
                      type="text"
                      value={questionnaire.pageTitles[question.page || 1] ?? ''}
                      onChange={(e) => {
                        const pageNumber = question.page || 1;
                        setQuestionnaire(prev => ({
                          ...prev,
                          pageTitles: {
                            ...prev.pageTitles,
                            [pageNumber]: e.target.value || ''
                          }
                        }), `page/${pageNumber}`);
                      }}
                      placeholder={`Page ${question.page || 1}`}
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={question.isImportantToCheck || false}
                      onChange={(e) => updateQuestion(path, 'isImportantToCheck', e.target.checked)}
                    />
                    À ne pas oublier
                  </label>
                </>
              )}
            </Settings>

            {/* Gestion des images pour les questions imageMap */}
            {question.type === 'imageMap' && (
              <div style={{ marginBottom: '0.75rem' }}>
                {!question.questionImage?.src ? (
                  <div style={{
                    padding: '0.5rem 0'
                  }}>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleQuestionImageUpload(e, path)}
                      className="hidden"
                      id={`question-image-${questionId}`}
                    />
                    <label
                      htmlFor={`question-image-${questionId}`}
                    >
                      <CompactSecondaryButton as="span"><ImagePlus /> Choisir l'image de la question</CompactSecondaryButton>
                    </label>
                  </div>
                ) : (
                  <div>
                    <div style={{ position: 'relative' }}>
                      <img
                        src={question.questionImage.src}
                        alt="Question"
                        style={{ width: '100%' }}
                      />
                      <div style={{ position: 'absolute', top: '0.5rem', right: '0.5rem' }}>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleQuestionImageUpload(e, path)}
                          className="hidden"
                          id={`question-image-change-${questionId}`}
                        />
                        <label
                          htmlFor={`question-image-change-${questionId}`}
                          style={{ cursor: 'pointer' }}
                        >
                          <CompactIconButton as="span" variant="secondary">
                            <Camera />
                          </CompactIconButton>
                        </label>
                      </div>
                    </div>

                    <ImageMapEditor
                      image={question.questionImage}
                      areas={question.questionImage.areas || []}
                      onAreasChange={(newAreas) =>
                        updateQuestion(path, 'questionImage', {
                          ...question.questionImage,
                          areas: newAreas
                        })
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {/* Options pour choix unique/multiple */}
            {['single', 'multiple'].includes(question.type) && (
              <div>
                {question.options?.map((option, oIndex) => (
                  <OptionCard key={option.id || `${questionId}-option-${oIndex}`} data-path={`${questionId}-options-${oIndex}`}>
                    <CompactOptionContainer>
                      <OptionLine>
                        <ModernInput
                          value={option.text || ''}
                          onChange={(e) => updateQuestion([...path, 'options', oIndex], 'text', e.target.value)}
                          placeholder={`Option ${oIndex + 1}`}
                          aria-label={`Option ${oIndex + 1}`}
                        />

                        {/* Images pour les options */}
                        <ImageUploadComponent
                          onImageUpload={handleImageUpload}
                          currentImage={option.image?.src}
                          id={`${questionId}-options-${oIndex}`}
                          onAddCaption={handleAddCaption}
                          caption={option.image?.caption}
                          questionnaireTitle={questionnaire.title}
                        />

                        {/* Fiches pour les options */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          {(questionnaire.links[`${questionId}-options-${oIndex}`] || []).map((link, index) => (
                            <SheetChip key={index} title={link.title || `Fiche ${index + 1}`} onEdit={() => handleOpenLinkEditor(`${questionId}-options-${oIndex}`, index)} onDelete={() => handleDeleteLink(`${questionId}-options-${oIndex}`, index)} />
                          ))}

                          <CompactIconButton
                            variant="secondary"
                            onClick={() => handleOpenLinkEditor(`${questionId}-options-${oIndex}`)}
                            title="Ajouter une fiche"
                          >
                            <FilePlus />
                          </CompactIconButton>
                        </div>

                        <CompactIconButton
                          variant="secondary"
                          onClick={() => addQuestion([...path, 'options', oIndex, 'subQuestions'])}
                          title="Ajouter une sous-question"
                        >
                          <ListPlus />
                        </CompactIconButton>

                        <CompactIconButton
                          variant="danger"
                          onClick={() => deleteOption([...path, 'options', oIndex], question.id)}
                          title="Supprimer l'option"
                        >
                          <Trash2 />
                        </CompactIconButton>
                      </OptionLine>

                      {/* Sous-questions */}
                      {option.subQuestions?.length > 0 && (
                        <SubQuestionWrapper>
                          {option.subQuestions.map((subQuestion, sqIndex) =>
                            renderQuestion(subQuestion, [...path, 'options', oIndex, 'subQuestions', sqIndex])
                          )}
                        </SubQuestionWrapper>
                      )}
                    </CompactOptionContainer>
                  </OptionCard>
                ))}

                <AddButton onClick={() => addOption(path)}>Ajouter une option</AddButton>
              </div>
            )}
          </ModernQuestionContent>
        )}
      </ModernQuestionCard>
    );
  }, [expandedQuestions, moveQuestion, toggleQuestion, updateQuestion, handleQuestionImageUpload, duplicateQuestion, addQuestion, deleteQuestion, deleteOption, addOption, questionnaire.title, handleOpenLinkEditor, handleDeleteLink, questionnaire.links, handleImageUpload, handleAddCaption, questionnaire.pageTitles, setQuestionnaire, canMoveUp, canMoveDown, id]);

  if (missing) return <ErrorMessage message="Impossible d'ouvrir ce questionnaire. Il a peut-être été supprimé, ou il n'est pas à toi." />;

  return (
    <ModernCreatorWrapper>
      <Head>
        <h1>{id ? 'Modifier le questionnaire' : 'Nouveau questionnaire'}</h1>
        <Modes role="group" aria-label="Affichage">
          <button type="button" aria-pressed={!showPreview} onClick={() => setShowPreview(false)}>Écrire</button>
          <button type="button" aria-pressed={showPreview} onClick={() => setShowPreview(true)}>Aperçu</button>
        </Modes>
      </Head>

      {!showPreview && (
          <ModernCreatorCard>
            <ModernTitleInput
              type="text"
              value={questionnaire.title}
              onChange={(e) => updateQuestionnaire('title', e.target.value)}
              placeholder="Titre du questionnaire"
              aria-label="Titre du questionnaire"
            />

            {questionnaire.questions.map((question, index) =>
              renderQuestion(question, [index])
            )}

            <CompactButtonGroup>
              <CompactSuccessButton onClick={handleSave}>Enregistrer</CompactSuccessButton>
              <AddButton onClick={() => addQuestion()} aria-label="Ajouter une question"><Plus className="short" /><span className="long">Ajouter une question</span><span className="short">Question</span></AddButton>
              <Travel>
                <CompactIconButton type="button" onClick={history.undo} disabled={!history.canUndo} aria-label="Annuler" title={`Annuler (${KEYS.undo})`}><Undo2 /></CompactIconButton>
                <CompactIconButton type="button" onClick={history.redo} disabled={!history.canRedo} aria-label="Rétablir" title={`Rétablir (${KEYS.redo})`}><Redo2 /></CompactIconButton>
              </Travel>
            </CompactButtonGroup>
          </ModernCreatorCard>
      )}

      {showPreview && (
              <QuestionnairePreview
                questions={questionnaire.questions}
                selectedOptions={questionnaire.selectedOptions}
                setSelectedOptions={(questionId, optionIndex, type) => {
                  setQuestionnaire(prev => ({
                    ...prev,
                    selectedOptions: {
                      ...prev.selectedOptions,
                      [questionId]: type === 'single' ? [optionIndex] :
                        [...(prev.selectedOptions[questionId] || [])].includes(optionIndex) ?
                        prev.selectedOptions[questionId].filter(i => i !== optionIndex) :
                        [...(prev.selectedOptions[questionId] || []), optionIndex]
                    }
                  }), undefined, { saved: true }); // un essai : pas de quoi retenir quelqu'un sur la page
                }}
                crTexts={questionnaire.crData?.crTexts || {}}
                setCRTexts={(newCRTexts) => updateQuestionnaire('crData', {
                  ...questionnaire.crData,
                  crTexts: newCRTexts
                })}
                freeTexts={questionnaire.crData?.freeTexts || {}}
                onFreeTextChange={handleFreeTextChange}
                showCRFields={false}
                questionnaireLinks={questionnaire.links}
                questionnaireId={id}
                questionnaire={questionnaire}
                setQuestionnaire={setQuestionnaire}
              />
      )}

      {/* Modales */}
      {showLinkEditor && (
        <LinkEditor
          onClose={() => setShowLinkEditor(false)}
          onSave={handleSaveLink}
          elementId={currentEditingElement.elementId}
          questionnaireTitle={questionnaire.title}
          linkIndex={currentEditingElement.linkIndex}
          initialContent={
            currentEditingElement.linkIndex !== undefined
              ? questionnaire.links[currentEditingElement.elementId]?.[currentEditingElement.linkIndex]?.content || ""
              : ""
          }
          initialTitle={
            currentEditingElement.linkIndex !== undefined
              ? questionnaire.links[currentEditingElement.elementId]?.[currentEditingElement.linkIndex]?.title || ""
              : ""
          }
        />
      )}

    </ModernCreatorWrapper>
  );
};

export default QuestionnaireCreator;
