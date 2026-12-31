// Une page avec des modifications non enregistrées prévient avant qu'on la quitte.
import { useCallback, useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import { ask } from '../components/shared/Dialogs';

let pending = false;
/** Pour ne pas chasser quelqu'un de sa page quand sa session expire. */
export const hasUnsaved = () => pending;

const DEFAULT = {
  title: 'Quitter sans enregistrer ?',
  text: 'Tes modifications seront perdues.',
  confirm: 'Quitter sans enregistrer',
  cancel: 'Continuer à modifier',
};

/** Rend une fonction à appeler juste avant de partir après un enregistrement réussi. */
export default function useUnsaved(dirty, question = DEFAULT) {
  const isDirty = useRef(dirty);
  isDirty.current = dirty;

  useEffect(() => {
    pending = dirty;
    if (!dirty) return undefined;
    const warn = (event) => { if (isDirty.current) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => { pending = false; window.removeEventListener('beforeunload', warn); };
  }, [dirty]);

  const blocker = useBlocker(useCallback(
    ({ currentLocation, nextLocation }) => isDirty.current && currentLocation.pathname !== nextLocation.pathname, []
  ));

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    ask({ ...question, danger: true }).then((leave) => (leave ? blocker.proceed() : blocker.reset()));
  }, [blocker.state]);

  return useCallback(() => { isDirty.current = false; pending = false; }, []);
}
