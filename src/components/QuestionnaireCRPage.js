import LoadingSpinner from './LoadingSpinner';
import ErrorMessage from './ErrorMessage';
import { say } from './shared/Dialogs';
import useUnsaved from '../utils/unsaved';
import { fillLayout, lede, pageHeading, pageLayout, pageTitle, primaryControl, reportPanel, reportText } from './shared/designSystem';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'react-router-dom';
import axios from '../utils/axiosConfig';
import cleanHtml from '../utils/cleanHtml';
import QuestionnairePreview from './QuestionnairePreview';
import set from 'lodash/set';
import styled from 'styled-components';

const ModernPageContainer = styled.div`
  ${pageLayout}
`;

const PageHeader = styled.div`
  ${pageHeading}
  > p { ${lede} }
`;

const ModernCard = styled.div`
  min-width: 0;
`;

const ModernTitle = styled.h1`
  ${pageTitle}
`;

const ContentWrapper = styled.div`${fillLayout}`;
const PreviewSection = styled.section`${reportPanel}`;
const PreviewContent = styled.div`${reportText}`;

const SaveButton = styled.button`
  ${primaryControl}
  margin-top: 1rem;
`;



const QuestionnaireCRPage = () => {
  const { id } = useParams();
  const [questionnaire, setQuestionnaire] = useState(null);
  const [selectedOptions, setSelectedOptions] = useState({});
  const [crTexts, setCRTexts] = useState({});
  const [freeTexts, setFreeTexts] = useState({});
  const [hiddenQuestions, setHiddenQuestions] = useState({});
  const [editableCR, setEditableCR] = useState('');
  const crRef = useRef(null);
  const [written, setWritten] = useState(false);
  const [missing, setMissing] = useState(false);
  useUnsaved(written);

  const fetchQuestionnaire = useCallback(async () => {
    try {
      const response = await axios.get(`/questionnaires/${id}`);
      const loadedQuestionnaire = response.data;
      setQuestionnaire(loadedQuestionnaire);
      setSelectedOptions(loadedQuestionnaire.selectedOptions || {});
      setCRTexts(loadedQuestionnaire.crData?.crTexts || {});
      setFreeTexts(loadedQuestionnaire.crData?.freeTexts || {});
      setHiddenQuestions(loadedQuestionnaire.hiddenQuestions || {});
    } catch (error) {
      console.error('Erreur lors du chargement du questionnaire:', error);
      setMissing(true);
    }
  }, [id]);

  useEffect(() => {
    fetchQuestionnaire();
  }, [fetchQuestionnaire]);

  useEffect(() => {
    const headerTitle = document.getElementById('header-title');
    if (headerTitle && questionnaire) {
      headerTitle.textContent = questionnaire.title;
    }
  }, [questionnaire]);

  const generateCR = useCallback(() => {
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
        if (question.type === 'imageMap' && question.questionImage) {
          // Gérer les zones sélectionnées pour l'image interactive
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
            if (question.text === 'INDICATION' || question.text === 'CONCLUSION') {
              addContent(`<strong>${question.text} :</strong>`, true, section);
              addContent(freeText, false, section);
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
            const option = question.options?.[index];
            if (!option) return;
            const crText = crTexts[question.id]?.[index];
            if (crText) {
              addContent(crText, false, section);
              // Si l'option doit être incluse dans la conclusion
              if (option.includeInConclusion) {
                conclusionContent.push(crText);
              }
            }
            if (option.subQuestions) {
              generateCRRecursive(option.subQuestions, section);
            }
          });
        }
      });
    };
  
    if (questionnaire && Array.isArray(questionnaire.questions)) {
      generateCRRecursive(questionnaire.questions, mainContent);
    }
  
    // Ajouter la section conclusion si nécessaire
    if (conclusionContent.length > 0) {
      mainContent.push(''); // Ligne vide avant la conclusion
      mainContent.push('<strong>CONCLUSION :</strong>');
      conclusionContent.forEach(content => {
        mainContent.push(content);
      });
    }
  
    return mainContent.join('\n');
  }, [questionnaire, selectedOptions, crTexts, freeTexts]);

  useEffect(() => {
    const generatedCR = generateCR();
    setEditableCR(generatedCR);
  }, [generateCR]);

  const handleCRTextChange = useCallback((questionId, optionIndex, text) => {
    setWritten(true);
    setCRTexts(prev => {
      const newCRTexts = {
        ...prev,
        [questionId]: {
          ...(prev[questionId] || {}),
          [optionIndex]: text
        }
      };
      setEditableCR(generateCR());
      return newCRTexts;
    });
  }, [generateCR]);

  const handleFreeTextChange = useCallback((questionId, value) => {
    setWritten(true);
    setFreeTexts(prev => ({ ...prev, [questionId]: value }));
  }, []);

  const handleOptionChange = useCallback((questionId, optionIndex, questionType) => {
    setSelectedOptions(prevOptions => {
      const newOptions = { ...prevOptions };
      if (!newOptions[questionId]) {
        newOptions[questionId] = [];
      }
      if (questionType === 'single') {
        newOptions[questionId] = [optionIndex];
      } else if (questionType === 'multiple') {
        const index = newOptions[questionId].indexOf(optionIndex);
        if (index > -1) {
          newOptions[questionId] = newOptions[questionId].filter(i => i !== optionIndex);
        } else {
          newOptions[questionId] = [...newOptions[questionId], optionIndex];
        }
      }
      return newOptions;
    });
  }, []);

  const handleOptionUpdate = useCallback((path, updatedOption) => {
    setWritten(true);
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

  const handleSave = useCallback(async () => {
    try {
      const dataToSave = {
        ...questionnaire,
        selectedOptions,
        crData: { crTexts, freeTexts },
        hiddenQuestions
      };
      
      const response = await axios.put(`/questionnaires/${id}`, dataToSave);
      
      if (response.data) {
        setQuestionnaire(response.data);
        setWritten(false);
        say('Phrases enregistrées.');
      }
    } catch (error) {
      console.error('Erreur lors de la sauvegarde:', error);
      if (![401, 500].includes(error.response?.status)) say("Les phrases n'ont pas pu être enregistrées. Réessaie.", { error: true });
    }
  }, [questionnaire, selectedOptions, crTexts, freeTexts, hiddenQuestions, id]);

  const toggleQuestionVisibility = useCallback((questionId) => {
    setWritten(true);
    setHiddenQuestions(prev => ({
      ...prev,
      [questionId]: !prev[questionId]
    }));
  }, []);

  if (missing) return <ErrorMessage message="Impossible d'ouvrir ce questionnaire. Il a peut-être été supprimé, ou il n'est pas à toi." />;
  if (!questionnaire) return <LoadingSpinner />;

 return (
  <ModernPageContainer>
    <PageHeader>
      <ModernTitle>{questionnaire?.title || "Compte rendu"}</ModernTitle>
      <p>Coche une réponse pour écrire la phrase qu'elle ajoute au compte rendu.</p>
    </PageHeader>

    <ContentWrapper>
      <ModernCard>
        <QuestionnairePreview
          title=""
          questions={questionnaire.questions}
          selectedOptions={selectedOptions}
          setSelectedOptions={handleOptionChange}
          crTexts={crTexts}
          setCRTexts={setCRTexts}
          freeTexts={freeTexts}
          onFreeTextChange={handleFreeTextChange}
          showCRFields={true}
          hiddenQuestions={hiddenQuestions}
          toggleQuestionVisibility={toggleQuestionVisibility}
          showAddButton={false}
          questionnaireLinks={questionnaire.links}
          questionnaireId={id}
          onOptionUpdate={handleOptionUpdate}
          onCRTextChange={handleCRTextChange}
        />
      </ModernCard>

      <PreviewSection>
          <h2>Compte rendu obtenu</h2>
          <PreviewContent
            ref={crRef}
            contentEditable={true}
            onBlur={(e) => setEditableCR(e.target.innerHTML)}
            dangerouslySetInnerHTML={{ __html: cleanHtml(editableCR) }}
          />
          <SaveButton onClick={handleSave}>
            Enregistrer
          </SaveButton>
      </PreviewSection>
    </ContentWrapper>
  </ModernPageContainer>
);
};

export default QuestionnaireCRPage;