import { useEffect, useState } from 'react';
import axios from './axiosConfig';
import { LISTS, recallList, rememberList } from './caseList';

// Où se trouve ce cas dans sa liste. Ouvert par un lien direct, il est replacé dans « Mes cas » ou « Cas partagés ».
export default function useCaseSequence(caseDoc) {
  const id = caseDoc?._id;
  const home = caseDoc?.isMine ? '/cases-list' : '/public-cases';
  const [list, setList] = useState(() => recallList(id));

  useEffect(() => {
    if (!id) return undefined;
    const known = recallList(id);
    setList(known);
    if (known) return undefined;
    let current = true;
    axios.get(LISTS[home].url)
      .then(({ data }) => {
        const cases = data?.cases || [];
        if (!current || !cases.some((item) => item._id === id)) return;
        rememberList(home, cases);
        setList(recallList(id));
      })
      .catch((error) => console.error('Liste des cas indisponible :', error)); // le cas reste utilisable sans elle
    return () => { current = false; };
  }, [id, home]);

  const from = list?.from || home;
  const position = list ? list.ids.indexOf(id) : -1;
  return {
    from,
    label: LISTS[from].label,
    position,
    total: list?.ids.length || 0,
    previous: position > 0 ? list.ids[position - 1] : null,
    next: position >= 0 ? list.ids[position + 1] || null : null,
  };
}
