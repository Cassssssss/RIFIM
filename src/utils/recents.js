// « Ouverts récemment » : les derniers protocoles et questionnaires ouverts sur
// cet appareil. Les cas n'y figurent pas, leur titre donnerait le diagnostic.
import { useEffect, useState } from 'react';

const MAX = 4;
const CHANGED = 'rifim:recents';
const key = () => `recents:${localStorage.getItem('username') || ''}`;

export function readRecents() {
  try {
    const list = JSON.parse(localStorage.getItem(key()));
    return Array.isArray(list) ? list.filter((r) => r && r.to && r.label) : [];
  } catch (error) {
    return [];
  }
}

const write = (list) => {
  try { localStorage.setItem(key(), JSON.stringify(list.slice(0, MAX))); } catch (error) { /* stockage plein ou bloqué */ }
  window.dispatchEvent(new Event(CHANGED));
};

export const noteOpened = (to, label) => write([{ to, label }, ...readRecents().filter((r) => r.to !== to)]);
export const forgetOpened = (to) => write(readRecents().filter((r) => r.to !== to));

export function useRecents() {
  const [list, setList] = useState(readRecents);
  useEffect(() => {
    const update = () => setList(readRecents());
    window.addEventListener(CHANGED, update);
    return () => window.removeEventListener(CHANGED, update);
  }, []);
  return list;
}
