import LoadingSpinner from './LoadingSpinner';
import ErrorMessage from './ErrorMessage';
import { control, dialog, fillLayout, overlay, pageHeading, pageLayout, pageTitle, primaryControl, reportPanel, reportText, stickyBar } from './shared/designSystem';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import axios from '../utils/axiosConfig';
import { forgetOpened, noteOpened } from '../utils/recents';
import { forgetAnswers, forgottenQuestions, keepAnswers, readAnswers, startingAnswers } from '../utils/answers';
import cleanHtml from '../utils/cleanHtml';
import useUnsaved from '../utils/unsaved';
import { say } from './shared/Dialogs';
import QuestionnairePreview from './QuestionnairePreview';
import { X } from 'lucide-react';
import set from 'lodash/set';
import styled from 'styled-components';

const ModernPageContainer = styled.div`
  ${pageLayout}
`;

const PageHeader = styled.div`
  ${pageHeading}
`;

const ModernCard = styled.div`
  min-width: 0;
`;

const ModernTitle = styled.h1`
  ${pageTitle}
  margin-right: auto;
`;

const ContentWrapper = styled.div`${fillLayout}`;
const PreviewSection = styled.section`
  ${reportPanel}
  scroll-margin-top: calc(var(--sticky-top) + 12px);
  .copy { @media (max-width: 1024px) { display: none; } }
`;
const PreviewContent = styled.div`${reportText}`;

const ButtonGroup = styled.div`
  display: flex;
  gap: 0.5rem;
  margin-top: 1rem;
  flex-wrap: wrap;
`;

const SecondaryButton = styled.button`
  ${control}
`;

const SaveButton = styled.button`
  ${primaryControl}
`;

const RemoveImageButton = styled.button.attrs({ type: 'button', 'aria-label': "Retirer l'image" })`
  position: absolute;
  top: 0;
  right: 0;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: ${({ theme }) => theme.radii.sm};
  cursor: pointer;
  background: ${({ theme }) => theme.film};
  color: #fff;
`;

// Sur un écran étroit, le compte rendu est sous les questions : cette barre garde la
// copie sous la main et mène d'un bout à l'autre.
const NarrowBar = styled.div`
  ${stickyBar}
  display: none;
  gap: 0.5rem;
  margin-top: 1.5rem;
  margin-bottom: calc(-1 * var(--pad-b));
  @media (max-width: 1024px) { display: flex; }
`;

// Les réponses gardées la dernière fois : proposées, jamais remises d'office.
const Kept = styled.p`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.75rem;
  margin: 0 0 1.1rem;
  color: ${({ theme }) => theme.textSecondary};
`;

const Overlay = styled.div`${overlay}`;

const Dialog = styled.div`
  ${dialog}
  width: 32rem;
  h2 { margin: 0 0 0.5rem; font-size: 1.375rem; }
  ul { margin: 0.75rem 0 1.25rem; padding-left: 1.2rem; }
`;

// Avancement : le pourcentage et une fine jauge.
const ProgressText = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: ${({ theme }) => theme.textSecondary};
  font-variant-numeric: tabular-nums;
  &::after {
    content: '';
    width: 120px;
    height: 6px;
    border-radius: 999px;
    background: linear-gradient(${({ theme }) => theme.primary}, ${({ theme }) => theme.primary}) no-repeat 0 0 / ${({ $value }) => $value}% 100% ${({ theme }) => theme.border};
    transition: background-size 0.25s;
  }
`;

const LEAVING = {
  title: 'Quitter ce compte rendu ?',
  text: 'Il n’a été ni copié ni enregistré depuis ta dernière réponse.',
  confirm: 'Quitter',
  cancel: 'Rester ici',
};

const QuestionnaireUsePage = () => {
  const { id } = useParams();
  const [questionnaire, setQuestionnaire] = useState(null);
  const [missing, setMissing] = useState(false);
  const [selectedOptions, setSelectedOptions] = useState({});
  const [crTexts, setCRTexts] = useState({});
  const [freeTexts, setFreeTexts] = useState({});
  const [insertedImages, setInsertedImages] = useState([]);
  // Les questions telles que le serveur les donne, et les réponses gardées la dernière fois.
  const [base, setBase] = useState([]);
  const [kept, setKept] = useState(null);
  const [unanswered, setUnanswered] = useState(null);
  const [hiddenQuestions, setHiddenQuestions] = useState({});
  const [editableCR, setEditableCR] = useState('');
  const crRef = useRef(null);
  const report = useRef(null);
  const [reading, setReading] = useState(false); // le compte rendu est à l'écran
  const [written, setWritten] = useState(false);
  useUnsaved(written, LEAVING);

  // Calcul du pourcentage de progression
  const progressPercentage = useMemo(() => {
    if (!questionnaire?.questions) return 0;
    
    // Compter UNIQUEMENT les questions principales visibles (pas cachées, pas les sous-questions)
    const countMainVisibleQuestions = (questions) => {
      let count = 0;
      
      questions.forEach(question => {
        // Ne compter que si la question N'EST PAS cachée ET est une question principale
        const isHidden = hiddenQuestions && hiddenQuestions[question.id];
        const isAnswerableQuestion = ['single', 'multiple', 'text', 'number', 'imageMap'].includes(question.type);
        
        if (!isHidden && isAnswerableQuestion) {
          count++;
        }
        // NE PAS compter les sous-questions du tout
      });
      
      return count;
    };

    // Compter UNIQUEMENT les questions principales visibles qui sont répondues
    const countAnsweredMainQuestions = (questions) => {
      let answered = 0;
      
      questions.forEach(question => {
        // Ne compter que si la question N'EST PAS cachée ET est répondue
        const isHidden = hiddenQuestions && hiddenQuestions[question.id];
        const isAnswerableQuestion = ['single', 'multiple', 'text', 'number', 'imageMap'].includes(question.type);
        
        if (!isHidden && isAnswerableQuestion) {
          // Une question est considérée comme répondue si elle a au moins une réponse
          const hasAnswer = 
            (selectedOptions[question.id] && selectedOptions[question.id].length > 0) ||
            (freeTexts[question.id] && freeTexts[question.id].trim() !== '');
          
          if (hasAnswer) {
            answered++;
          }
        }
        // NE PAS compter les sous-questions du tout
      });
      
      return answered;
    };

    const totalMainQuestions = countMainVisibleQuestions(questionnaire.questions);
    const answeredMainQuestions = countAnsweredMainQuestions(questionnaire.questions);
    
    
    return totalMainQuestions > 0 ? Math.round((answeredMainQuestions / totalMainQuestions) * 100) : 0;
  }, [questionnaire, selectedOptions, freeTexts, hiddenQuestions]);

  useEffect(() => {
    const fetchQuestionnaire = async () => {
      try {
        const { data } = await axios.get(`/questionnaires/${id}`);
        const start = startingAnswers(data);
        setQuestionnaire(data);
        setBase(data.questions);
        setKept(readAnswers(id, data.questions));
        setSelectedOptions(start.selectedOptions);
        setFreeTexts(start.freeTexts);
        setCRTexts(data.crData?.crTexts || {});
        setHiddenQuestions(data.hiddenQuestions || {});
        noteOpened(`/use/${id}`, data.title);
      } catch (error) {
        console.error('Erreur lors du chargement du questionnaire:', error);
        if (error.response?.status === 404) forgetOpened(`/use/${id}`);
        setMissing(true);
      }
    };
    setMissing(false);
    setWritten(false);
    fetchQuestionnaire();
  }, [id]);

  useEffect(() => {
    if (!questionnaire || !window.IntersectionObserver) return undefined;
    const observer = new IntersectionObserver(([entry]) => setReading(entry.isIntersecting), { rootMargin: '0px 0px -35% 0px' });
    observer.observe(report.current);
    return () => observer.disconnect();
  }, [Boolean(questionnaire)]);

  useEffect(() => {
    const headerTitle = document.getElementById('header-title');
    if (headerTitle && questionnaire) {
      headerTitle.textContent = questionnaire.title;
    }
  }, [questionnaire]);

  const generateCR = () => {
    let mainContent = [];
    let conclusionContent = [];
    
    const addContent = (content, isTitle = false, section) => {
      if (isTitle || content.startsWith('<strong>') || content.startsWith('<u>')) {
        section.push('');
      }
      section.push(content.trim());
    };
    
    const generateCRRecursive = (questions, section) => {
      questions.forEach(question => {
        // Ajouter la gestion des imageMap ici
        if (question.type === 'imageMap' && question.questionImage) {
          const selectedAreas = selectedOptions[question.id] || [];
          selectedAreas.forEach(areaIndex => {
            const crText = crTexts[question.id]?.[areaIndex];
            if (crText) {
              addContent(crText, false, section);
            }
          });
        } else if (question.type === 'text' || question.type === 'number') {
          const freeText = freeTexts[question.id];
          if (freeText) {
            if (question.text === 'INDICATION') {
              addContent(`<strong>${question.text} :</strong>`, true, section);
              addContent(freeText, false, section);
            } else if (question.text === 'Conclusion') {
              // Ignorer le champ CONCLUSION car on le génère automatiquement
            } else {
              addContent(freeText, false, section);
            }
          }
        } else if (question.text === 'TECHNIQUE') {
          const selectedIndices = selectedOptions[question.id] || [];
          const techniqueResponses = selectedIndices
            .map(index => question.options[index]?.text)
            .filter(Boolean);
          if (techniqueResponses.length > 0) {
            addContent('<strong>TECHNIQUE :</strong>', true, section);
            addContent(techniqueResponses.join(', ') + '.', false, section);
          }
        } else {
          const selectedIndices = selectedOptions[question.id] || [];
          selectedIndices.forEach(index => {
            const option = question.options[index];
            if (!option) return;
  
            const crText = crTexts[question.id]?.[index];
            if (crText) {
              addContent(crText, false, section);
              
              if (option.includeInConclusion) {
                conclusionContent.push(crText);
              }
            }
  
            if (option.subQuestions && option.subQuestions.length > 0) {
              generateCRRecursive(option.subQuestions, section);
            }
          });
        }
      });
    };
    
    if (questionnaire && Array.isArray(questionnaire.questions)) {
      generateCRRecursive(questionnaire.questions, mainContent);
    }
  
    if (conclusionContent.length > 0) {
      mainContent.push('');
      mainContent.push('<strong>Conclusion :</strong>');
      conclusionContent.forEach(content => {
        mainContent.push(content);
      });
    }
  
    return mainContent.join('\n');
  };

  useEffect(() => {
    const generatedCR = generateCR();
    setEditableCR(generatedCR);
  }, [questionnaire, selectedOptions, crTexts, freeTexts]);

  const handleFreeTextChange = useCallback((questionId, value) => {
    setWritten(true);
    setFreeTexts(prev => ({ ...prev, [questionId]: value }));
  }, []);

  const handleImageInsert = useCallback((image) => {
    setInsertedImages(prev => [...prev, image.src]);
  }, []);

  const handleImageRemove = useCallback((index) => {
    setInsertedImages(prev => prev.filter((_, i) => i !== index));
  }, []);

  const handleOptionUpdate = useCallback((path, updatedOption) => {
    setQuestionnaire(prev => {
      if (!prev) return prev;
  
      const newQuestionnaire = JSON.parse(JSON.stringify(prev));
      const pathString = path.reduce((acc, curr) => {
        if (typeof curr === 'number') {
          return `${acc}[${curr}]`;
        } else {
          return `${acc}.${curr}`;
        }
      }, 'questions');
  
      set(newQuestionnaire, pathString, updatedOption);
      return newQuestionnaire;
    });
  
    setEditableCR(generateCR());
  }, [generateCR]);

  const copyToClipboard = async () => {
    const forgotten = forgottenQuestions(questionnaire.questions, { selectedOptions, freeTexts, hiddenQuestions });
    if (forgotten.length > 0) {
      const copyAnyway = await new Promise((resolve) => { setUnanswered({ questions: forgotten, resolve }); });
      setUnanswered(null);
      if (!copyAnyway) return;
    }
    try {
      // Le texte tel qu'il s'affiche, retouches comprises, sans le code de mise en forme.
      await navigator.clipboard.writeText(crRef.current.innerText.trim());
      setWritten(false);
      say('Compte rendu copié.');
    } catch (err) {
      console.error('Erreur lors de la copie:', err);
      say("Le compte rendu n'a pas pu être copié.", { error: true });
    }
  };

  const handleOptionChange = useCallback((questionId, optionIndex, questionType) => {
    setWritten(true);
    setSelectedOptions(prev => {
      const newSelectedOptions = { ...prev };
      
      if (!newSelectedOptions[questionId]) {
        newSelectedOptions[questionId] = [];
      }
      
      if (questionType === 'single') {
        newSelectedOptions[questionId] = [optionIndex];
      } else if (questionType === 'multiple') {
        const currentSelections = [...newSelectedOptions[questionId]];
        const index = currentSelections.indexOf(optionIndex);
        
        if (index > -1) {
          currentSelections.splice(index, 1);
        } else {
          currentSelections.push(optionIndex);
        }
        
        newSelectedOptions[questionId] = currentSelections;
      }
      
      return newSelectedOptions;
    });
  }, []);

  // Les questions sont gardées avec les réponses pour leurs cases « Conclusion ».
  const keep = () => {
    const done = keepAnswers(id, base, { questions: questionnaire.questions, selectedOptions, freeTexts });
    if (done) { setKept(null); setWritten(false); }
    if (done) say('Réponses enregistrées dans ce navigateur.');
    else say("Les réponses n'ont pas pu être enregistrées.", { error: true });
  };

  const resume = () => {
    setQuestionnaire((prev) => ({ ...prev, questions: kept.questions }));
    setSelectedOptions(kept.selectedOptions);
    setFreeTexts(kept.freeTexts);
    setKept(null);
  };

  const erase = () => {
    forgetAnswers(id);
    setKept(null);
  };

  if (missing) return <ErrorMessage message="Impossible d'ouvrir ce questionnaire. Il a peut-être été supprimé, ou il est privé." />;
  if (!questionnaire) return <LoadingSpinner />;

  return (
    <ModernPageContainer>
      <PageHeader>
        <ModernTitle>{questionnaire?.title || "Questionnaire"}</ModernTitle>
        <ProgressText $value={progressPercentage}>Rempli à {progressPercentage} %</ProgressText>
      </PageHeader>

      <ContentWrapper>
        <ModernCard>
          {kept && (
            <Kept>
              {kept.outdated
                ? 'Le questionnaire a changé depuis les dernières réponses enregistrées : elles ne peuvent plus être reprises.'
                : `Réponses enregistrées le ${new Date(kept.at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.`}
              {!kept.outdated && <SecondaryButton onClick={resume}>Reprendre</SecondaryButton>}
              <SecondaryButton onClick={erase}>Effacer</SecondaryButton>
            </Kept>
          )}
          <QuestionnairePreview
              questions={questionnaire.questions}
              selectedOptions={selectedOptions}
              setSelectedOptions={handleOptionChange}
              crTexts={crTexts}
              setCRTexts={setCRTexts}
              freeTexts={freeTexts}
              onFreeTextChange={handleFreeTextChange}
              showCRFields={false}
              onImageInsert={handleImageInsert}
              hiddenQuestions={hiddenQuestions}
              toggleQuestionVisibility={() => {}}
              questionnaireLinks={questionnaire.links}
              questionnaireId={id}
              onOptionUpdate={handleOptionUpdate}
              questionnaire={questionnaire}
              handleOpenLinkEditor={() => {}}
            />
        </ModernCard>

        <PreviewSection ref={report}>
            <h2>Compte rendu</h2>
              <PreviewContent
                ref={crRef}
                contentEditable={true}
                onInput={() => setWritten(true)}
                onBlur={(e) => setEditableCR(e.target.innerHTML)}
                dangerouslySetInnerHTML={{ __html: cleanHtml(editableCR) }}
              />
              {insertedImages.length > 0 && (
                <div style={{ marginTop: '1rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {insertedImages.map((src, index) => (
                    <div key={index} style={{ position: 'relative', maxWidth: '150px', maxHeight: '150px' }}>
                      <img
                        src={src}
                        alt={`Image insérée ${index + 1}`}
                        style={{
                          maxWidth: '100%',
                          maxHeight: '100%',
                          objectFit: 'contain',
                          borderRadius: 10
                        }}
                      />
                      <RemoveImageButton onClick={() => handleImageRemove(index)}>
                        <X size={16} />
                      </RemoveImageButton>
                    </div>
                  ))}
                </div>
              )}
              <ButtonGroup>
                <SaveButton className="copy" onClick={copyToClipboard}>Copier le compte rendu</SaveButton>
                <SecondaryButton onClick={keep}>Enregistrer les réponses</SecondaryButton>
              </ButtonGroup>
        </PreviewSection>
      </ContentWrapper>
      <NarrowBar>
        <SaveButton onClick={copyToClipboard}>Copier</SaveButton>
        <SecondaryButton onClick={() => (reading ? window.scrollTo({ top: 0 }) : report.current.scrollIntoView())}>{reading ? 'Revenir aux questions' : 'Voir le compte rendu'}</SecondaryButton>
      </NarrowBar>
      {unanswered && (
        <Overlay>
          <Dialog role="alertdialog" aria-modal="true" aria-label="Questions sans réponse">
            <h2>{unanswered.questions.length > 1 ? 'Des questions importantes sont sans réponse' : 'Une question importante est sans réponse'}</h2>
            <ul>{unanswered.questions.map((q) => <li key={q.id}>{q.text}</li>)}</ul>
            <ButtonGroup>
              <SaveButton onClick={() => unanswered.resolve(false)} autoFocus>Revenir au questionnaire</SaveButton>
              <SecondaryButton onClick={() => unanswered.resolve(true)}>Copier quand même</SecondaryButton>
            </ButtonGroup>
          </Dialog>
        </Overlay>
      )}
    </ModernPageContainer>
  );
};

export default QuestionnaireUsePage;