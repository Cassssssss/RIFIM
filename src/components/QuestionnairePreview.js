import { field, quietControl, segmented } from './shared/designSystem';
import React, { useState } from 'react';
import styled from 'styled-components';
import { Camera, EyeOff, Eye, ChevronDown, ChevronUp, Plus, Italic } from 'lucide-react';

// ==================== STYLED COMPONENTS AVEC SUPPORT MODE SOMBRE ====================

const ImagePreviewWrapper = styled.div`
  position: fixed;
  z-index: 9999;
  padding: 8px;
  border-radius: ${({ theme }) => theme.radii.xl};
  background: ${({ theme }) => theme.film};
  color: #fff;
  img { border-radius: 8px; }
  p { margin: 6px 4px 2px; }
`;

const FormatButton = styled.button`
  ${quietControl}
  min-width: 32px;
  padding: 0.25rem 0.4rem;
`;

const PreviewWrapper = styled.div`
  width: 100%;
  min-width: 0;
  max-width: 100%;
`;

const Pages = styled.div`
  position: relative;
  margin-bottom: 1.1rem;
  > div { ${segmented} }
  > input { position: absolute; z-index: 10; top: calc(100% + 6px); left: 0; width: 14rem; }
`;

const PageTitleInput = styled.input`
  ${field}
`;

// Input de texte libre avec styles adaptatifs
const FreeTextInput = styled.textarea`
  ${field}
  min-height: 90px;
`;

// Input numérique avec styles adaptatifs
const NumberInput = styled.input`
  ${field}
  max-width: 12rem;
`;

// ==================== COMPOSANTS VISUELS CORRIGÉS ====================

// Une question ; une sous-question est posée sur un fond teinté, sous sa réponse.
const ModernQuestionCard = styled.div`
  padding: ${({ $depth }) => ($depth ? '0' : '1rem 0 1.15rem')};
  border-top: ${({ $depth, theme }) => ($depth ? '0' : `1px solid ${theme.border}`)};
`;

const ModernQuestionHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 30px;
  font-size: ${({ $depth }) => ($depth ? '0.96875rem' : '1.0625rem')};
  font-weight: 600;
  line-height: 1.35;
  color: ${({ theme }) => theme.text};
  svg { width: 18px; height: 18px; }
  button { display: inline-flex; align-items: center; justify-content: center; min-width: 32px; min-height: 32px; border-radius: ${({ theme }) => theme.radii.sm}; color: ${({ theme }) => theme.textSecondary}; }
  button:hover { background: ${({ theme }) => theme.segment} !important; }
`;

const ModernQuestionContent = styled.div`
  padding-top: 0.5rem;
`;

// Remplir : les réponses en pastilles côte à côte, les précisions dessous.
// Rédiger les phrases : une réponse par ligne, avec son champ de texte.
const Answers = styled.div`
  display: flex;
  flex-direction: ${({ $list }) => ($list ? 'column' : 'row')};
  flex-wrap: ${({ $list }) => ($list ? 'nowrap' : 'wrap')};
  gap: 0.5rem;
  > .answer { display: ${({ $list }) => ($list ? 'block' : 'contents')}; }
`;

const Details = styled.div`
  order: 1;
  flex: 1 0 100%;
  min-width: 0;
  max-width: 100%;
  margin-top: ${({ $list }) => ($list ? '0.5rem' : 0)};
  padding: 0.7rem 1rem 0.95rem;
  border-radius: ${({ theme }) => theme.radii.xl};
  background: ${({ theme, $depth }) => ($depth % 2 ? theme.background : theme.backgroundSecondary)};
  > small { display: block; color: ${({ theme }) => theme.textSecondary}; font-size: 0.875rem; }
`;

const ModernOptionCard = styled.label`
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.25rem 0.6rem;
  max-width: 100%;
  min-height: 42px;
  padding: 0.35rem 1rem 0.35rem 0.8rem;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ $checked, theme }) => ($checked ? theme.selected : theme.background)};
  box-shadow: inset 0 0 0 ${({ $checked, theme }) => ($checked ? `2px ${theme.primary}` : `1px ${theme.borderControl}`)};
  color: ${({ theme }) => theme.text};
  cursor: pointer;
  line-height: 1.35;
  ${({ $list }) => $list && 'display: flex;'}
  &:hover { background: ${({ theme, $checked }) => ($checked ? theme.selected : theme.hover)}; }
  &:focus-within { outline: 2px solid ${({ theme }) => theme.action}; outline-offset: 2px; }
  input[type='radio'], input[type='checkbox'] {
    width: 17px;
    height: 17px;
    min-width: 17px;
    min-height: 17px;
    margin: 0;
    padding: 0;
    appearance: auto;
    flex-shrink: 0;
    accent-color: ${({ theme }) => theme.primary};
  }
  .option-text {
    flex: ${({ $list }) => ($list ? 1 : '0 1 auto')};
    min-width: 0;
    overflow-wrap: anywhere;
    font-weight: ${({ $checked }) => ($checked ? 600 : 450)};
  }
  .option-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.2rem 0.75rem;
    svg { width: 18px; height: 18px; color: ${({ theme }) => theme.textSecondary}; }
    button[aria-label] { display: grid; place-items: center; min-width: 28px; min-height: 28px; border: 0; border-radius: 7px; background: none; &:hover { background: ${({ theme }) => theme.segment}; } }
    label { display: inline-flex; align-items: center; gap: 0.4rem; cursor: pointer; }
    label input[type='checkbox'] { width: 15px; height: 15px; min-width: 15px; min-height: 15px; }
    label span { font-size: 0.875rem; color: ${({ theme }) => theme.textSecondary}; }
  }
  .option-actions:empty { display: none; }
  @media (pointer: coarse) { min-height: 46px; }
`;

// Conteneur pour les champs CR avec support mode sombre
const CRFieldContainer = styled.div`
  margin: 0.5rem 0 0.75rem 1.65rem;
`;

const ImageMapContainer = styled.div`
  position: relative;
  width: 100%;
  margin: 1rem 0;
  
  img, svg {
    width: 100%;
    height: auto;
    display: block;
  }
  
  svg {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
  }
`;

// Dans un nouvel onglet : ouvrir une fiche ne doit pas effacer les réponses en cours.
const SheetLink = styled.a.attrs({ target: '_blank', rel: 'noopener' })`
  ${quietControl}
  min-height: 28px;
  padding: 0.1rem 0.45rem;
  color: ${({ theme }) => theme.primary};
  font-size: 0.875rem;
`;

// ==================== FONCTIONS UTILITAIRES ====================

const getColorValues = (color) => {
  const colors = {
    blue: '0, 123, 255',
    red: '255, 0, 0',
    green: '0, 255, 0',
    yellow: '255, 255, 0'
  };
  return colors[color] || colors.blue;
};

const createPathFromPoints = (points) => {
  if (!points || points.length < 2) return '';
  return (
    points
      .map((point, i) => `${i === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
      .join(' ') + ' Z'
  );
};

// ==================== COMPOSANTS UTILITAIRES ====================

const ImagePreview = ({ image, alt, position }) => (
  <ImagePreviewWrapper style={{ left: `${position.x}px`, top: `${position.y}px` }}>
    <img 
      src={image.src} 
      alt={alt} 
      style={{ 
        maxWidth: '400px', 
        maxHeight: '400px', 
        width: 'auto', 
        height: 'auto', 
        objectFit: 'contain' 
      }} 
    />
    <p>
      {image.caption || 'Pas de légende'}
    </p>
  </ImagePreviewWrapper>
);

const TextFormatButtons = ({ onBold, onUnderline, onItalic, onSize, onCenter }) => (
  <div className="flex items-center gap-1 mb-2">
    <FormatButton onClick={onBold}>B</FormatButton>
    <FormatButton onClick={onUnderline}>U</FormatButton>
    <FormatButton onClick={onItalic}><Italic size={14} /></FormatButton>
    <FormatButton onClick={() => onSize('12px')}>Petit</FormatButton>
    <FormatButton onClick={() => onSize('16px')}>Moyen</FormatButton>
    <FormatButton onClick={() => onSize('20px')}>Grand</FormatButton>
    <FormatButton onClick={onCenter}>Centrer</FormatButton>
  </div>
);

// ==================== COMPOSANT PRINCIPAL ====================

const QuestionPreview = ({ 
  question, 
  path = [],
  depth = 0, 
  selectedOptions, 
  setSelectedOptions, 
  crTexts, 
  setCRTexts, 
  freeTexts,
  onFreeTextChange,
  showCRFields = false,
  onImageInsert,
  hiddenQuestions,
  toggleQuestionVisibility,
  imageCaptions,
  showAddButton = true,
  questionnaireLinks,
  questionnaireId,
  onOptionUpdate,
  handleImageUpload,
  handleAddCaption,
  handleOpenLinkEditor,
  questionnaire
}) => {
  const questionId = path.join('-');
  const [isExpanded, setIsExpanded] = useState(true);
  const [showImage, setShowImage] = useState(null);
  const [imagePosition, setImagePosition] = useState({ x: 0, y: 0 });

  if (!question || !question.id) return null;
  if (hiddenQuestions && hiddenQuestions[question.id] && !showCRFields) return null;

  const handleOptionChange = (optionIndex) => {
    if (typeof setSelectedOptions === 'function') {
      setSelectedOptions(question.id, optionIndex, question.type);
    }
  };

  const handleCRTextChange = (optionIndex, text) => {
    setCRTexts(prev => ({
      ...prev,
      [question.id]: {
        ...(prev[question.id] || {}),
        [optionIndex]: text
      }
    }));
  };

  const isOptionSelected = (optionIndex) => {
    if (!selectedOptions?.[question.id]) return false;
    return selectedOptions[question.id].includes(optionIndex);
  };

  // Plusieurs réponses cochées ont des précisions : on rappelle à laquelle elles tiennent.
  const severalDetailed = (question.options || []).filter((o, i) => o?.subQuestions?.length && isOptionSelected(i)).length > 1;

  const handleMouseEnter = (e, optionId) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setImagePosition({
      x: rect.right + 10,
      y: rect.top
    });
    setShowImage(optionId);
  };

  const handleMouseLeave = () => {
    setShowImage(null);
  };

  const sheetsOf = (elementId) => questionnaireId && questionnaireLinks?.[elementId]?.map((link, index) => (
    <SheetLink key={index} href={`/questionnaire/${questionnaireId}/link/${elementId}/${index}`} onClick={(e) => e.stopPropagation()}>
      {link.title || `Fiche ${index + 1}`}
    </SheetLink>
  ));

  return (
    <div className="question-preview" style={{ width: '100%', maxWidth: '100%' }}>
      <ModernQuestionCard $depth={depth}>
        <ModernQuestionHeader $depth={depth}>
          <span style={{ flexGrow: 1 }}>
            {question.text}
            {question.isImportantToCheck && <span style={{ fontWeight: 400, marginLeft: '0.5rem' }}>(à ne pas oublier)</span>}
          </span>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {sheetsOf(questionId)}
            {showCRFields && toggleQuestionVisibility && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleQuestionVisibility(question.id);
                }}
                style={{
                  padding: '0.25rem',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                                  }}
              >
                {hiddenQuestions[question.id] ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            )}
            
            {question.image && (
              <div
                className="relative cursor-pointer"
                onMouseEnter={(e) => handleMouseEnter(e, questionId)}
                onMouseLeave={handleMouseLeave}
              >
                <Camera size={18} />
              </div>
            )}
            
            <button
              aria-label={isExpanded ? `Replier ${question.text}` : `Déplier ${question.text}`}
              aria-expanded={isExpanded}
              onClick={() => setIsExpanded(!isExpanded)}
              style={{
                padding: '0.25rem',
                background: 'none',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
          </div>
        </ModernQuestionHeader>

        {showImage === questionId && question.image && (
          <ImagePreview 
            image={question.image}
            alt="Question"
            position={imagePosition}
          />
        )}

        {isExpanded && (
          <ModernQuestionContent>
            {/* IMAGE MAP */}
            {question.type === 'imageMap' && question.questionImage && (
              <ImageMapContainer>
                <img 
                  src={question.questionImage.src} 
                  alt={question.questionImage.alt || "Image interactive"} 
                  style={{ 
                    width: '100%', 
                    height: 'auto',
                    maxWidth: '600px'
                  }}
                />
                {question.questionImage.areas && (
                  <svg style={{ width: '100%', height: '100%' }}>
                    {question.questionImage.areas.map((area, areaIndex) => {
                      const isSelected = selectedOptions?.[question.id]?.includes(areaIndex);
                      
                      if (area.shape === 'circle') {
                        return (
                          <circle
                            key={areaIndex}
                            cx={area.coords[0]}
                            cy={area.coords[1]}
                            r={area.coords[2]}
                            fill={isSelected ? `rgba(${getColorValues(area.color || 'blue')}, 0.3)` : 'transparent'}
                            stroke={`rgb(${getColorValues(area.color || 'blue')})`}
                            strokeWidth="2"
                            style={{ cursor: 'pointer' }}
                            onClick={() => handleOptionChange(areaIndex)}
                          />
                        );
                      } else if (area.shape === 'polygon' && area.points) {
                        return (
                          <path
                            key={areaIndex}
                            d={createPathFromPoints(area.points)}
                            fill={isSelected ? `rgba(${getColorValues(area.color || 'blue')}, 0.3)` : 'transparent'}
                            stroke={`rgb(${getColorValues(area.color || 'blue')})`}
                            strokeWidth="2"
                            style={{ cursor: 'pointer' }}
                            onClick={() => handleOptionChange(areaIndex)}
                          />
                        );
                      }
                      return null;
                    })}
                  </svg>
                )}
              </ImageMapContainer>
            )}

            {/* OPTIONS AVEC STYLE MÉDICAL CLAIR */}
            {['single', 'multiple'].includes(question.type) && (
              <Answers $list={showCRFields}>
                {question.options?.map((option, optionIndex) => {
                  if (!option) return null;
                  const optionId = `${questionId}-options-${optionIndex}`;
                  const checked = isOptionSelected(optionIndex);

                  return (
                    <div key={option?.id || optionId} className="answer">
                      <ModernOptionCard
                        $checked={checked}
                        $list={showCRFields}
                        onClick={(e) => {
                          e.preventDefault();
                          handleOptionChange(optionIndex);
                        }}
                      >
                        <input
                          type={question.type === 'single' ? 'radio' : 'checkbox'}
                          checked={checked}
                          onChange={(e) => handleOptionChange(optionIndex)}
                          name={`question-${question.id}`}
                          style={{ pointerEvents: "none" }}
                          onClick={e => e.stopPropagation()}
                        />
                        
                        <span className="option-text">{option.text}</span>
                        
                        <div className="option-actions">
                          {sheetsOf(optionId)}

                          {option.image && (
                            <>
                              <div 
                                className="relative cursor-pointer"
                                onMouseEnter={(e) => handleMouseEnter(e, optionId)}
                                onMouseLeave={handleMouseLeave}
                              >
                                <Camera size={18} />
                              </div>
                              {showAddButton && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onImageInsert(option.image);
                                  }}
                                  aria-label="Insérer l'image dans le compte rendu"
                                >
                                  <Plus size={16} />
                                </button>
                              )}
                            </>
                          )}

                          {/* Utile une fois la réponse cochée : c'est elle qui passe en conclusion. */}
                          {(checked || showCRFields) && (
                            <label className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={option.includeInConclusion || false}
                                onChange={(e) => {
                                  if (typeof onOptionUpdate === 'function') {
                                    onOptionUpdate([...path, 'options', optionIndex], {
                                      ...option,
                                      includeInConclusion: e.target.checked
                                    });
                                  }
                                }}
                                className="w-4 h-4"
                              />
                              <span>Conclusion</span>
                            </label>
                          )}
                        </div>
                      </ModernOptionCard>

                      {showImage === optionId && option.image && (
                        <ImagePreview 
                          image={option.image}
                          alt="Option"
                          position={imagePosition}
                        />
                      )}

                      {showCRFields && isOptionSelected(optionIndex) && (
                        <CRFieldContainer>
                          <TextFormatButtons 
                            onBold={() => handleCRTextChange(optionIndex, `<strong>${crTexts[question.id]?.[optionIndex] || option.text}</strong>`)}
                            onUnderline={() => handleCRTextChange(optionIndex, `<u>${crTexts[question.id]?.[optionIndex] || option.text}</u>`)}
                            onItalic={() => handleCRTextChange(optionIndex, `<em>${crTexts[question.id]?.[optionIndex] || option.text}</em>`)}
                            onSize={(size) => handleCRTextChange(optionIndex, `<span style="font-size: ${size};">${crTexts[question.id]?.[optionIndex] || option.text}</span>`)}
                            onCenter={() => handleCRTextChange(optionIndex, `<div style="text-align: center;">${crTexts[question.id]?.[optionIndex] || option.text}</div>`)}
                          />
                          <FreeTextInput
                            value={crTexts[question.id]?.[optionIndex] || ''}
                            onChange={(e) => handleCRTextChange(optionIndex, e.target.value)}
                            placeholder="Texte du CR pour cette option"
                          />
                        </CRFieldContainer>
                      )}

                      {/* SOUS-QUESTIONS */}
                      {isOptionSelected(optionIndex) && option?.subQuestions?.map((subQuestion, sqIndex) => (
                        <Details key={subQuestion?.id || `${optionId}-sub-${sqIndex}`} $depth={depth} $list={showCRFields}>
                          {severalDetailed && sqIndex === 0 && <small>{option.text}</small>}
                          <QuestionPreview
                            question={subQuestion}
                            path={[...path, 'options', optionIndex, 'subQuestions', sqIndex]}
                            depth={depth + 1}
                            selectedOptions={selectedOptions}
                            setSelectedOptions={setSelectedOptions}
                            crTexts={crTexts}
                            setCRTexts={setCRTexts}
                            freeTexts={freeTexts}
                            onFreeTextChange={onFreeTextChange}
                            showCRFields={showCRFields}
                            onImageInsert={onImageInsert}
                            hiddenQuestions={hiddenQuestions}
                            toggleQuestionVisibility={toggleQuestionVisibility}
                            imageCaptions={imageCaptions}
                            showAddButton={showAddButton}
                            questionnaireLinks={questionnaireLinks}
                            questionnaireId={questionnaireId}
                            onOptionUpdate={onOptionUpdate}
                            handleImageUpload={handleImageUpload}
                            handleAddCaption={handleAddCaption}
                            handleOpenLinkEditor={handleOpenLinkEditor}
                            questionnaire={questionnaire}
                          />
                        </Details>
                      ))}
                    </div>
                  );
                })}
              </Answers>
            )}

            {/* CHAMP TEXTE LIBRE */}
            {question.type === 'text' && (
              <FreeTextInput
                value={freeTexts?.[question.id] || ''}
                onChange={(e) => onFreeTextChange(question.id, e.target.value)}
                aria-label={question.text}
              />
            )}

            {/* CHAMPS POUR LA TECHNIQUE */}
            {question.text === 'TECHNIQUE' && question.options && (
              <div className="space-y-3">
                {question.options.map((option, index) => (
                  <div key={index} className="space-y-2">
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        checked={selectedOptions?.[question.id]?.includes(index) || false}
                        onChange={() => handleOptionChange(index)}
                        className="mr-3 h-4 w-4"
                      />
                      <span>{option.text}</span>
                    </div>
                    
                    {showCRFields && selectedOptions?.[question.id]?.includes(index) && (
                      <CRFieldContainer>
                        <FreeTextInput
                          value={crTexts[question.id]?.[index] || ''}
                          onChange={(e) => handleCRTextChange(index, e.target.value)}
                          placeholder="Texte du CR pour cette option"
                        />
                      </CRFieldContainer>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* CHAMP NUMÉRIQUE */}
            {question.type === 'number' && (
              <NumberInput
                type="number"
                value={freeTexts?.[question.id] || ''}
                onChange={(e) => onFreeTextChange(question.id, e.target.value)}
                aria-label={question.text}
              />
            )}
          </ModernQuestionContent>
        )}
      </ModernQuestionCard>
    </div>
  );
};

// ==================== COMPOSANT PRINCIPAL QUESTIONNAIRE ====================

const QuestionnairePreview = ({ 
  questions,
  selectedOptions,
  setSelectedOptions,
  crTexts,
  setCRTexts,
  freeTexts,
  onFreeTextChange,
  showCRFields = false,
  onImageInsert,
  hiddenQuestions,
  toggleQuestionVisibility,
  imageCaptions,
  showAddButton = true,
  questionnaireLinks,
  questionnaireId,
  onOptionUpdate,
  handleImageUpload,
  handleAddCaption,
  handleOpenLinkEditor,
  questionnaire,
  setQuestionnaire 
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [editingPageTitle, setEditingPageTitle] = useState(null);

  if (!Array.isArray(questions)) return null;

  const currentQuestions = questions.filter(q => (q.page || 1) === currentPage);
  const maxPage = Math.max(...questions.map(q => q.page || 1), 1);
  const pageName = (page) => questionnaire?.pageTitles?.[page] || `Page ${page}`;

  return (
    <PreviewWrapper>
      {/* NAVIGATION PAGES */}
      {maxPage > 1 && (
        <Pages>
          <div role="group" aria-label="Pages du questionnaire">
            {[...Array(maxPage)].map((_, idx) => (
              <button key={idx} type="button" aria-pressed={currentPage === idx + 1} onClick={() => setCurrentPage(idx + 1)} onDoubleClick={() => setEditingPageTitle(idx + 1)}>
                {pageName(idx + 1)}
              </button>
            ))}
          </div>
          {editingPageTitle && setQuestionnaire && (
            <PageTitleInput
              type="text"
              aria-label="Nom de la page"
              value={pageName(editingPageTitle)}
              onChange={(e) => {
                const { value } = e.target;
                setQuestionnaire(prev => ({ ...prev, pageTitles: { ...prev.pageTitles, [editingPageTitle]: value } }), `page/${editingPageTitle}`);
              }}
              onBlur={() => setEditingPageTitle(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') setEditingPageTitle(null);
              }}
              autoFocus
            />
          )}
        </Pages>
      )}

      {/* QUESTIONS DE LA PAGE COURANTE */}
      <div>
        {currentQuestions.map((question, index) => (
          <QuestionPreview
            key={question?.id || index}
            question={question}
            path={[questions.findIndex(q => q.id === question.id)]}
            selectedOptions={selectedOptions}
            setSelectedOptions={setSelectedOptions}
            crTexts={crTexts}
            setCRTexts={setCRTexts}
            freeTexts={freeTexts}
            onFreeTextChange={onFreeTextChange}
            showCRFields={showCRFields}
            onImageInsert={onImageInsert}
            hiddenQuestions={hiddenQuestions}
            toggleQuestionVisibility={toggleQuestionVisibility}
            imageCaptions={imageCaptions}
            showAddButton={showAddButton}
            questionnaireLinks={questionnaireLinks}
            questionnaireId={questionnaireId}
            onOptionUpdate={onOptionUpdate}
            handleImageUpload={handleImageUpload}
            handleAddCaption={handleAddCaption}
            handleOpenLinkEditor={handleOpenLinkEditor}
            questionnaire={questionnaire}
          />
        ))}
      </div>
    </PreviewWrapper>
  );
};

export default QuestionnairePreview;
