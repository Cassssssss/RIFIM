import { forgetAnswers, forgottenQuestions, keepAnswers, readAnswers, startingAnswers } from './answers';

const comment = { id: 'libre', type: 'text', text: 'Commentaire' };
const technique = { id: 'technique', type: 'text', text: 'Technique' };
const meniscus = {
  id: 'menisque', type: 'multiple', text: 'Ménisque', isImportantToCheck: true,
  options: [{ text: 'Normal' }, { text: 'Fissure', subQuestions: [{ id: 'siege', type: 'text', text: 'Siège', isImportantToCheck: true }] }],
};
const questions = [comment, technique, meniscus];
const none = { selectedOptions: {}, freeTexts: {}, hiddenQuestions: {} };

beforeEach(() => localStorage.clear());

test("le texte et les cases d'un patient ne reviennent pas à l'ouverture, sauf dans les questions masquées", () => {
  const start = startingAnswers({
    questions,
    hiddenQuestions: { technique: true },
    selectedOptions: { menisque: [1] },
    crData: { freeTexts: { libre: 'Patient A', technique: 'Protocole standard', siege: 'Corne postérieure' } },
  });
  expect(start).toEqual({ selectedOptions: {}, freeTexts: { technique: 'Protocole standard' } });
});

test("ce qui est rangé dans une question masquée garde aussi son texte", () => {
  const start = startingAnswers({ questions, hiddenQuestions: { menisque: true }, selectedOptions: { menisque: [1] }, crData: { freeTexts: { siege: 'Corne postérieure' } } });
  expect(start).toEqual({ selectedOptions: { menisque: [1] }, freeTexts: { siege: 'Corne postérieure' } });
});

test('un questionnaire sans réponses enregistrées s’ouvre vide', () => {
  expect(startingAnswers({ questions })).toEqual({ selectedOptions: {}, freeTexts: {} });
  expect(startingAnswers()).toEqual({ selectedOptions: {}, freeTexts: {} });
});

test('« À ne pas oublier » signale les questions visibles sans réponse', () => {
  const ids = (answers) => forgottenQuestions(questions, { ...none, ...answers }).map((q) => q.id);
  expect(ids({})).toEqual(['menisque']);
  expect(ids({ selectedOptions: { menisque: [] } })).toEqual(['menisque']);
  expect(ids({ selectedOptions: { menisque: [0] } })).toEqual([]);
  expect(ids({ hiddenQuestions: { menisque: true } })).toEqual([]);
  // Une précision n'est demandée que si la réponse qui l'amène est cochée.
  expect(ids({ selectedOptions: { menisque: [1] } })).toEqual(['siege']);
  expect(ids({ selectedOptions: { menisque: [1] }, freeTexts: { siege: '  ' } })).toEqual(['siege']);
  expect(ids({ selectedOptions: { menisque: [1] }, freeTexts: { siege: 'Corne' } })).toEqual([]);
});

test('les réponses gardées reviennent, par personne et par questionnaire', () => {
  localStorage.setItem('username', 'a');
  const answers = { questions, selectedOptions: { menisque: [1] }, freeTexts: { siege: 'Corne' } };
  expect(keepAnswers('q1', questions, answers)).toBe(true);
  expect(readAnswers('q1', questions)).toMatchObject({ ...answers, outdated: false });
  expect(readAnswers('q2', questions)).toBeNull();
  localStorage.setItem('username', 'b');
  expect(readAnswers('q1', questions)).toBeNull();
  localStorage.setItem('username', 'a');
  forgetAnswers('q1');
  expect(readAnswers('q1', questions)).toBeNull();
});

test('des réponses données à une ancienne forme du questionnaire sont signalées', () => {
  keepAnswers('q1', questions, { questions, selectedOptions: { menisque: [1] }, freeTexts: {} });
  expect(readAnswers('q1', [meniscus]).outdated).toBe(true);
});

test('un stockage plein est annoncé au lieu de passer pour un succès', () => {
  const full = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
  expect(keepAnswers('q1', questions, {})).toBe(false);
  full.mockRestore();
});
