// Historique d'un formulaire : annuler et rétablir, au clavier ou par un bouton.
import { useCallback, useEffect, useReducer } from 'react';

const LIMIT = 100;     // actions retenues
const PAUSE = 700;     // ms sans frappe : la suite devient une nouvelle action
const LONGEST = 4000;  // ms : une longue frappe est coupée en plusieurs actions

// `base` : la dernière version enregistrée. Le formulaire est modifié quand `present` n'est plus elle.
export const startHistory = (present) => ({ base: present, past: [], present, future: [], group: null, startedAt: 0, lastAt: 0, jump: null });

export function historyReducer(state, action) {
  switch (action.type) {
    case 'set': {
      const present = typeof action.update === 'function' ? action.update(state.present) : action.update;
      if (present === state.present) return state;
      // Les lettres tapées à la suite dans un même champ ne font qu'une action.
      const same = Boolean(action.group) && action.group === state.group
        && action.at - state.lastAt < PAUSE && action.at - state.startedAt < LONGEST;
      return {
        // `saved` : cette modification est déjà sur le serveur.
        base: action.saved && state.present === state.base ? present : state.base,
        past: same ? state.past : [...state.past, state.present].slice(-LIMIT),
        present,
        future: [],
        group: action.group || null,
        startedAt: same ? state.startedAt : action.at,
        lastAt: action.at,
        jump: null,
      };
    }
    case 'undo':
      if (!state.past.length) return state;
      return { ...state, past: state.past.slice(0, -1), present: state.past[state.past.length - 1], future: [state.present, ...state.future], group: null, jump: { from: state.present } };
    case 'redo':
      if (!state.future.length) return state;
      return { ...state, past: [...state.past, state.present], present: state.future[0], future: state.future.slice(1), group: null, jump: { from: state.present } };
    case 'reset':
      return startHistory(typeof action.update === 'function' ? action.update(state.present) : action.update);
    default:
      return state;
  }
}

/**
 * Remplace useState. `set(valeur, groupe)` : les modifications rapprochées d'un
 * même groupe s'annulent ensemble. `reset` change la valeur et vide l'historique.
 * `dirty` : quelque chose n'est pas enregistré. `jump` : { from } juste après un retour, pour montrer ce qui a changé.
 */
export default function useHistory(initial, { enabled = true } = {}) {
  const [state, dispatch] = useReducer(historyReducer, initial, startHistory);
  const set = useCallback((update, group, { saved = false } = {}) => dispatch({ type: 'set', update, group, saved, at: Date.now() }), []);
  const reset = useCallback((update) => dispatch({ type: 'reset', update }), []);
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);

  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.defaultPrevented) return;
      const key = e.key.toLowerCase();
      const back = key === 'z' && !e.shiftKey;
      const forward = (key === 'z' && e.shiftKey) || (key === 'y' && e.ctrlKey);
      if (!back && !forward) return;
      if (document.querySelector('[aria-modal="true"]')) return; // une fenêtre est ouverte par-dessus
      e.preventDefault(); // l'annulation du navigateur ne connaît que le texte tapé
      (back ? undo : redo)();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, undo, redo]);

  return { value: state.present, set, reset, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0, dirty: state.present !== state.base, jump: state.jump };
}

/** Les raccourcis, tels qu'ils s'écrivent sur cet ordinateur. */
export const KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? { undo: '⌘Z', redo: '⇧⌘Z' } : { undo: 'Ctrl+Z', redo: 'Ctrl+Y' };

/** Chemin de la première question ou option qui diffère : [2, 'options', 0]. */
export function changedPath(before = [], after = []) {
  const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  const found = after.findIndex((item, i) => differs(item, before[i]));
  if (found < 0 && before.length === after.length) return [];
  const index = found < 0 ? after.length - 1 : found;
  if (index < 0) return [];
  if (before.length === after.length) {
    for (const list of ['options', 'subQuestions']) {
      if (differs(before[index]?.[list], after[index][list])) return [index, list, ...changedPath(before[index]?.[list], after[index][list])];
    }
  }
  return [index];
}
