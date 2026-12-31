// Réponses données à un questionnaire. Ce sont celles d'un patient, pas un modèle : elles
// restent dans ce navigateur et ne sont jamais écrites dans le questionnaire lui-même.

const key = (id) => `reponses:${localStorage.getItem('username') || ''}:${id}`;

/** Un questionnaire s'ouvre vide. Seules ses questions masquées gardent ce que l'auteur y a mis. */
export function startingAnswers({ questions, hiddenQuestions = {}, selectedOptions = {}, crData } = {}) {
  const start = { selectedOptions: {}, freeTexts: {} };
  const visit = (list, insideHidden) => (list || []).forEach((question) => {
    const hidden = Boolean(hiddenQuestions[question.id]);
    if (hidden && selectedOptions[question.id]) start.selectedOptions[question.id] = selectedOptions[question.id];
    if ((hidden || insideHidden) && crData?.freeTexts?.[question.id]) start.freeTexts[question.id] = crData.freeTexts[question.id];
    (question.options || []).forEach((option) => visit(option?.subQuestions, hidden || insideHidden));
  });
  visit(questions, false);
  return start;
}

/** Les questions « À ne pas oublier » visibles à l'écran et restées sans réponse. */
export function forgottenQuestions(questions, { selectedOptions, freeTexts, hiddenQuestions = {} }) {
  return (questions || []).flatMap((question) => {
    if (hiddenQuestions[question.id]) return [];
    const ticked = selectedOptions[question.id] || [];
    const answered = ticked.length > 0 || Boolean(freeTexts[question.id]?.trim());
    const inside = ticked.flatMap((index) => forgottenQuestions(question.options?.[index]?.subQuestions, { selectedOptions, freeTexts, hiddenQuestions }));
    return question.isImportantToCheck && !answered ? [question, ...inside] : inside;
  });
}

/** `questions` : celles du serveur. Les réponses sont notées par numéro, elles ne valent que pour elles. */
export function readAnswers(id, questions) {
  try {
    const kept = JSON.parse(localStorage.getItem(key(id)));
    return kept && { ...kept, outdated: kept.base !== JSON.stringify(questions) };
  } catch (error) {
    return null;
  }
}

export function keepAnswers(id, questions, answers) {
  try {
    localStorage.setItem(key(id), JSON.stringify({ ...answers, base: JSON.stringify(questions), at: Date.now() }));
    return true;
  } catch (error) {
    return false; // stockage plein ou bloqué
  }
}

export const forgetAnswers = (id) => localStorage.removeItem(key(id));
