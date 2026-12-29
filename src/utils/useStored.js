import { useCallback, useEffect, useState } from 'react';

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
};

// Petit objet de réglages gardé sur cet appareil.
export default function useStored(key) {
  const [stored, setStored] = useState(() => ({ key, value: read(key) }));
  useEffect(() => setStored(previous => (previous.key === key ? previous : { key, value: read(key) })), [key]);
  const update = useCallback((changes) => setStored((previous) => {
    const value = { ...previous.value, ...changes };
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch { /* Le réglage reste valable jusqu'à la fermeture de la page. */ }
    return { key, value };
  }), [key]);
  return [stored.value, update];
}
