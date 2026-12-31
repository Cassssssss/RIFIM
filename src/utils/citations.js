// Retrouve dans un texte les études citées (« Hermans 2011 », « ESSR 2016 ») et leur
// associe le lien donné dans les références du protocole.

// « Del Grande F et al. » → « Del Grande ». Une société savante est citée par son sigle, rangé dans la revue.
const namesOf = (ref) => {
  const author = (ref.authors || '').split(',')[0].replace(/\s*et al\.?\s*$/i, '').replace(/\s+[\p{Lu}-]{1,4}$/u, '').trim();
  return [author, (ref.journal || '').trim()].filter(Boolean);
};

// Renvoie des morceaux { text, url? } dont la suite redonne exactement le texte.
export function linkCitations(text, references) {
  const known = (references || []).filter((ref) => ref.year && ref.url)
    .flatMap((ref) => namesOf(ref).map((name) => ({ label: `${name} ${ref.year}`, url: ref.url })));
  const parts = [];
  let rest = text || '';
  while (rest) {
    let found = null;
    known.forEach((item) => {
      const at = rest.indexOf(item.label);
      if (at >= 0 && (!found || at < found.at || (at === found.at && item.label.length > found.label.length))) found = { ...item, at };
    });
    if (!found) { parts.push({ text: rest }); break; }
    if (found.at) parts.push({ text: rest.slice(0, found.at) });
    parts.push({ text: found.label, url: found.url });
    rest = rest.slice(found.at + found.label.length);
  }
  return parts;
}
