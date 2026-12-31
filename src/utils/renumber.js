// Dans un questionnaire, les phrases du compte rendu et les fiches sont rangées par numéro de
// question ou de réponse. Quand un numéro change, elles doivent suivre ce qu'elles décrivent.

/** Le nouveau numéro de chacun ; null : supprimé. */
export const afterRemoval = (removed) => (index) => (index === removed ? null : index - (index > removed ? 1 : 0));
export const afterSwap = (a, b) => (index) => ({ [a]: b, [b]: a }[index] ?? index);

/** `siblings` : chemin de la liste touchée, [] pour les questions, [0, 'options'] pour les réponses de la première. */
export function renumberKeys(record, siblings, next) {
  const prefix = siblings.map((part) => `${part}-`).join('');
  return Object.fromEntries(Object.entries(record || {}).flatMap(([key, value]) => {
    if (!key.startsWith(prefix)) return [[key, value]];
    const [index, ...inside] = key.slice(prefix.length).split('-');
    const moved = next(Number(index));
    return moved === null ? [] : [[prefix + [moved, ...inside].join('-'), value]];
  }));
}

/** Une réponse disparaît : ses phrases, ses cases déjà cochées et ses fiches avec elle, celles des autres suivent. */
export function withoutOption(questionnaire, questionId, path) {
  const next = afterRemoval(path[path.length - 1]);
  const { crData, selectedOptions, links } = questionnaire;
  return {
    ...questionnaire,
    links: renumberKeys(links, path.slice(0, -1), next),
    ...(crData?.crTexts?.[questionId] && { crData: { ...crData, crTexts: { ...crData.crTexts, [questionId]: renumberKeys(crData.crTexts[questionId], [], next) } } }),
    ...(selectedOptions?.[questionId] && { selectedOptions: { ...selectedOptions, [questionId]: selectedOptions[questionId].map(next).filter((index) => index !== null) } }),
  };
}
