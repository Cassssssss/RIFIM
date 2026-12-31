// Fiches et comptes rendus peuvent venir d'une autre personne : on ne garde que la mise en
// forme. Tout ce qui n'est pas dans ces listes est retiré, scripts compris.
const TAGS = new Set((
  'a abbr b blockquote br caption cite code col colgroup dd del div dl dt em figcaption figure h1 h2 h3 h4 h5 h6 hr i '
  + 'iframe img ins kbd li mark ol p pre q s small source span strong sub sup table tbody td tfoot th thead tr u ul video'
).split(' '));
const ATTRIBUTES = new Set('alt title width height colspan rowspan scope start type reversed controls span'.split(' '));
const STYLES = [
  'text-align', 'vertical-align', 'color', 'background-color', 'font-size', 'font-weight', 'font-style', 'font-family',
  'text-decoration', 'line-height', 'list-style-type', 'float', 'width', 'height', 'max-width', 'margin', 'margin-left',
  'margin-right', 'padding', 'padding-left', 'border', 'border-width', 'border-style', 'border-color', 'border-collapse',
];
const LINK = /^(https?:|mailto:)/i;
const MEDIA = /^(https?:|data:image\/(png|jpe?g|gif|webp);)/i;

const addressOf = (value, allowed) => {
  try {
    const { href } = new URL(value, window.location.href);
    return allowed.test(href) ? href : '';
  } catch (error) {
    return '';
  }
};

const copyInto = (parent, nodes) => nodes.forEach((node) => {
  if (node.nodeType === Node.TEXT_NODE) { parent.append(node.data); return; }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const tag = node.localName;
  if (!TAGS.has(tag)) {
    // Une balise inconnue disparaît, pas le texte qu'elle entoure ; un script ou un style, si.
    if (node instanceof HTMLElement && !/^(script|style|template|noscript|textarea|title|object|embed)$/.test(tag)) copyInto(parent, [...node.childNodes]);
    return;
  }
  const copy = parent.ownerDocument.createElement(tag);
  [...node.attributes].forEach(({ name, value }) => { if (ATTRIBUTES.has(name)) copy.setAttribute(name, value); });
  STYLES.forEach((name) => {
    const value = node.style?.getPropertyValue(name);
    if (value && !/url\(/i.test(value)) copy.style.setProperty(name, value);
  });
  if (tag === 'a') {
    const href = addressOf(node.getAttribute('href'), LINK);
    if (href) { copy.setAttribute('href', href); copy.setAttribute('target', '_blank'); copy.setAttribute('rel', 'noopener noreferrer'); }
  }
  if (['img', 'source', 'video', 'iframe'].includes(tag)) {
    const src = node.hasAttribute('src') ? addressOf(node.getAttribute('src'), MEDIA) : '';
    if (src) copy.setAttribute('src', src);
    else if (tag !== 'video') return;
  }
  if (tag === 'iframe') {
    // Une vidéo d'un autre site, jamais une page de celui-ci.
    if (!/^https:/.test(copy.getAttribute('src')) || new URL(copy.getAttribute('src')).origin === window.location.origin) return;
    copy.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
    copy.setAttribute('allowfullscreen', '');
  } else {
    copyInto(copy, [...node.childNodes]);
  }
  parent.append(copy);
});

export default function cleanHtml(html) {
  // Ce document-là n'exécute rien et ne télécharge rien.
  const { body } = new DOMParser().parseFromString(html || '', 'text/html');
  const result = document.implementation.createHTMLDocument('').body;
  copyInto(result, [...body.childNodes]);
  return result.innerHTML;
}
