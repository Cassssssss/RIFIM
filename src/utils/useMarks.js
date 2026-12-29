import { useCallback, useEffect, useMemo, useState } from 'react';
import useStored from './useStored';

// Outil choisi, marques posées et étalonnage des JPG d'un cas. Les marques vivent tant que la page est ouverte.
export default function useMarks(caseId) {
  const [tool, setTool] = useState(null);
  const [marks, setMarks] = useState([]);
  const [scales, setScales] = useStored(`rifim.viewer.scale.v1:${caseId}`); // séquence → taille d'un pixel, en mm

  useEffect(() => {
    setTool(null);
    setMarks([]);
  }, [caseId]);

  useEffect(() => {
    if (!tool) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !event.target.closest?.('input')) setTool(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [tool]);

  const add = useCallback((mark) => {
    const id = `${Date.now()}-${Math.random()}`;
    setMarks(previous => [...previous, { ...mark, id }]);
    return id;
  }, []);
  const change = useCallback((id, changes) => (
    setMarks(previous => previous.map(mark => (mark.id === id ? { ...mark, ...changes } : mark)))
  ), []);
  const remove = useCallback((id) => setMarks(previous => previous.filter(mark => mark.id !== id)), []);
  const clear = useCallback(() => setMarks([]), []);
  const calibrate = useCallback((folder, mm) => setScales({ [folder]: mm }), [setScales]);

  return useMemo(
    () => ({ tool, setTool, marks, scales, add, change, remove, clear, calibrate }),
    [tool, marks, scales, add, change, remove, clear, calibrate]
  );
}
