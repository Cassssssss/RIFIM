// Un protocole : ses versions, sa durée, puis chaque séquence avec son image, sa
// justification et ses réglages.
import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import axios from '../utils/axiosConfig';
import { ask, say } from './shared/Dialogs';
import LoadingSpinner from './LoadingSpinner';
import ErrorMessage from './ErrorMessage';
import RatingStars from './RatingStars';
import { Actions, Button, ButtonLink, Meta, MoreMenu, QuietButton, Segmented, formatDate } from './shared/Page';
import { sectionTitle } from './shared/designSystem';
import { linkCitations } from '../utils/citations';
import { forgetOpened, noteOpened } from '../utils/recents';
import { firstVersion, formatMinutes, needsReview, optionalOf, parseMinutes, placeText, recommendedVersion, safeUrl, sequencesOf, totalOf, versionSummaries } from '../utils/protocolVersions';

const PARAMETERS = {
  plane: 'Plan', TR: 'TR', TE: 'TE', TI: 'TI', FOV: 'FOV', matrix: 'Matrice', sliceThickness: 'Coupe',
  spacing: 'Espacement', flipAngle: 'Angle', NEX: 'NEX', bandwidth: 'Bande passante', others: 'À noter',
};
const UNITS = { TR: 'ms', TE: 'ms', TI: 'ms', FOV: 'mm', sliceThickness: 'mm', spacing: 'mm', flipAngle: '°', bandwidth: 'Hz/px' };

// L'unité n'est ajoutée que si la valeur est un nombre nu.
const withUnit = (key, value) => (UNITS[key] && /[\d.,]$/.test(String(value).trim()) ? `${value} ${UNITS[key]}`.replace(' °', '°') : value);

const Head = styled.header`
  padding: 32px 40px 26px;
  h1 { max-width: 24ch; font-size: clamp(1.75rem, 1.2rem + 1.6vw, 2.5rem); letter-spacing: -0.025em; line-height: 1.1; overflow-wrap: anywhere; }
  .indication { max-width: 68ch; margin: 12px 0 0; color: ${({ theme }) => theme.textSecondary}; font-size: 1.0625rem; white-space: pre-line; }
  .choice { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 20px; margin-top: 22px; }
  .choice strong { font-size: 1.625rem; font-weight: 600; letter-spacing: -0.02em; }
  .choice small { color: ${({ theme }) => theme.textSecondary}; font-size: 1rem; }
  .when { max-width: 80ch; margin-top: 12px; color: ${({ theme }) => theme.textSecondary}; white-space: pre-line; }
  .when b { color: ${({ theme }) => theme.accent}; font-weight: 600; }
  .back { margin-top: 4px; button { min-height: 0; padding: 4px 0; border: 0; background: none; color: ${({ theme }) => theme.primary}; font: inherit; font-weight: 600; cursor: pointer; &:hover { text-decoration: underline; } } @media print { display: none; } }
  .source { margin-top: 6px; b { color: ${({ theme }) => theme.text}; font-weight: 600; } }
  ${Actions} { margin: 16px 0 0; @media print { display: none; } }
  .note { margin-top: 14px; font-size: 0.90625rem; }
  @media (max-width: 900px) { padding: 14px 16px 22px; }
  @media print { padding: 0 0 12px; }
`;

// En haut de la page tant que l'auteur n'a pas vérifié le protocole.
const Review = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 24px;
  padding: 14px 40px;
  background: color-mix(in srgb, ${({ theme }) => theme.warning} 15%, transparent);
  p { flex: 1 1 320px; max-width: 68ch; }
  b { color: ${({ theme }) => theme.warning}; font-weight: 650; }
  @media (max-width: 900px) { margin-top: 10px; padding: 14px 16px; }
  @media print { display: none; }
`;

// La durée de l'examen, séquence par séquence : un bloc par séquence, de largeur
// proportionnelle, avec le numéro qu'elle porte dans le tableau dessous. Le nom ne
// s'écrit que si le bloc est assez large. Les absentes restent en fente grise.
const Timeline = styled.div`
  display: flex;
  gap: 3px;
  margin-top: 20px;
  button {
    container-type: inline-size;
    flex: 1 1 0;
    min-width: 0;
    height: 68px;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: 9px;
    background: ${({ theme }) => theme.navActive};
    color: ${({ theme }) => theme.navActiveText};
    font-size: 0.84375rem;
    font-weight: 550;
    line-height: 1.25;
    text-align: left;
    transition: flex-grow 0.35s, background 0.25s;
    &:hover { filter: brightness(1.18); }
  }
  button > span { display: flex; align-items: flex-start; gap: 7px; height: 100%; padding: 8px 9px; }
  b { flex: none; font-weight: 600; opacity: 0.75; }
  i { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; font-style: normal; hyphens: auto; }
  @container (max-width: 80px) {
    button > span { gap: 4px; padding: 8px 6px; font-size: 0.75rem; }
  }
  @container (max-width: 65px) {
    i { display: none; }
    button > span { justify-content: center; align-items: center; padding: 0; }
    b { opacity: 1; }
  }
  button[data-optional='true'] { border: 1.5px dashed ${({ theme }) => theme.navActive}; background: transparent; color: ${({ theme }) => theme.text}; &:hover { filter: none; background: ${({ theme }) => theme.selected}; } }
  .plus { align-self: center; flex: none; padding: 0 9px; color: ${({ theme }) => theme.textSecondary}; font-size: 1.375rem; line-height: 1; }
  button[data-off='true'] { border: 0; flex: 0 0 11px !important; background: ${({ theme }) => theme.border}; > span { display: none; } }
  @media (max-width: 700px) { button { height: 50px; border-radius: 7px; } button > span { padding: 7px 6px; } i { -webkit-line-clamp: 2; } .plus { padding: 0 4px; } }
  @media print { display: none; }
`;

// Tout le protocole en un coup d'œil. Un clic sur une ligne mène au détail.
const SummaryBox = styled.div`container-type: inline-size;`;
const Summary = styled.table`
  width: 100%;
  margin-top: 14px;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
  th, td { padding: 8px 12px 8px 0; border-bottom: 1px solid ${({ theme }) => theme.border}; text-align: left; vertical-align: top; }
  thead th { padding-top: 0; color: ${({ theme }) => theme.textSecondary}; font-size: 0.875rem; font-weight: 500; white-space: nowrap; }
  thead small { display: inline; margin-left: 3px; font-size: 0.8125rem; }
  tbody th { font-weight: 600; }
  td.wide { white-space: nowrap; }
  td.plane { white-space: normal; }
  tbody tr { cursor: pointer; &:hover { background: ${({ theme }) => theme.hover}; } }
  .n { width: 1%; padding-left: 8px; color: ${({ theme }) => theme.textSecondary}; font-weight: 500; }
  .time { white-space: nowrap; }
  button { min-height: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; &:hover { color: ${({ theme }) => theme.primary}; } }
  small { display: block; color: ${({ theme }) => theme.textSecondary}; font-size: 0.90625rem; font-weight: 400; }
  .brief { display: none; }
  tr.extra { cursor: default; &:hover { background: none; } td { padding: 18px 0 6px 8px; font-weight: 600; } span { color: ${({ theme }) => theme.textSecondary}; font-weight: 400; } }
  tr.split > * { padding-bottom: 2px; border-bottom: 0; }
  tr.condition td { padding-top: 0; color: ${({ theme }) => theme.textSecondary}; font-size: 0.90625rem; }
  em { color: ${({ theme }) => theme.accent}; font-style: normal; font-weight: 600; }
  @container (max-width: 660px) { thead small { display: block; margin: 0; } }
  @container (max-width: 540px) {
    .wide { display: none; }
    .brief { display: block; }
    .time { padding-right: 4px; text-align: right; }
    th, td { padding-right: 10px; }
  }
  @media print { tr { break-inside: avoid; } }
`;
const SETTINGS = [['TR', 'TR', 'ms'], ['TE', 'TE', 'ms'], ['sliceThickness', 'Coupe', 'mm'], ['FOV', 'FOV', 'mm']];
// Dans le tableau, le plan tient en un mot ou deux : son calage est écrit dans le détail.
const cellOf = (key, value) => String(value || '').split(key === 'plane' ? ',' : /\s*m[ms]$/)[0];
const briefOf = (p = {}) => [cellOf('plane', p.plane), p.TR && `TR ${p.TR}`, p.TE && `TE ${p.TE}`, p.sliceThickness && `coupe ${withUnit('sliceThickness', p.sliceThickness)}`].filter(Boolean).join(', ');

const Sequence = styled.article`
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 18px 30px;
  padding: 28px 40px;
  border-top: 1px solid ${({ theme }) => theme.border};
  scroll-margin-top: 12px;
  &[data-plain='true'] { grid-template-columns: minmax(0, 1fr); }
  h2 { font-size: 1.4375rem; > span { margin-right: 0.5rem; color: ${({ theme }) => theme.textSecondary}; font-weight: 500; } }
  .time { margin: 4px 0 12px; color: ${({ theme }) => theme.accent}; font-weight: 600; }
  .only { grid-column: 1 / -1; font-size: 1.125rem; font-weight: 600; span { color: ${({ theme }) => theme.accent}; } small { display: block; margin-top: 2px; color: ${({ theme }) => theme.textSecondary}; font-size: 0.9375rem; font-weight: 400; } }
  .text p { max-width: 68ch; white-space: pre-line; + p:not(.time) { margin-top: 10px; } }
  .text .source { color: ${({ theme }) => theme.textSecondary}; font-size: 0.9375rem; b { font-weight: 600; } }
  @media (max-width: 1000px) { grid-template-columns: minmax(0, 1fr); padding: 22px 16px; }
  @media print { padding: 14px 0; break-inside: avoid; }
`;

// Les séquences facultatives : une zone teintée à part, après celles de tout le monde.
const Extra = styled.section`
  border-top: 1px solid ${({ theme }) => theme.border};
  background: ${({ theme }) => theme.segment};
  > header { padding: 26px 40px 20px; }
  > header h2 { ${sectionTitle} margin-bottom: 4px; }
  > header p { color: ${({ theme }) => theme.textSecondary}; }
  ${Sequence} { border-top-color: ${({ theme }) => theme.borderControl}; }
  > header + ${Sequence} { scroll-margin-top: 112px; }
  @media (max-width: 1000px) { > header { padding: 22px 16px 16px; } }
  @media print { margin-top: 10px; border-top-width: 3px; > header { padding: 14px 0 6px; } }
`;

const Settings = styled.dl`
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  margin: 18px 0 0;
  font-variant-numeric: tabular-nums;
  div.wide { flex-basis: 100%; }
  dt { color: ${({ theme }) => theme.textSecondary}; font-size: 0.875rem; }
  dd { margin: 0; font-weight: 600; }
  div.wide dd { max-width: 68ch; font-weight: 400; }
`;

const Figure = styled.figure`
  margin: 0;
  + figure { margin-top: 18px; }
  .film { display: block; overflow: hidden; border-radius: ${({ theme }) => theme.radii.xl}; background: ${({ theme }) => theme.film}; }
  img { display: block; width: 100%; max-height: 440px; object-fit: contain; }
  figcaption { max-width: 68ch; padding-top: 9px; color: ${({ theme }) => theme.textSecondary}; font-size: 0.90625rem; }
  small { display: block; font-size: 0.8125rem; color: ${({ theme }) => theme.textLight}; }
  b { display: block; color: ${({ theme }) => theme.text}; font-weight: 600; }
  a { color: inherit; }
  @media print { img { max-height: 240px; } }
`;

const Block = styled.section`
  padding: 28px 40px;
  border-top: 1px solid ${({ theme }) => theme.border};
  h2 { ${sectionTitle} }
  p, li, dd { max-width: 70ch; white-space: pre-line; }
  ul, ol { margin: 0; padding: 0; list-style: none; }
  ol { padding-left: 1.4rem; list-style: decimal; font-size: 0.90625rem; }
  li + li { margin-top: 9px; }
  dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 9px 24px; margin: 0; }
  dt { color: ${({ theme }) => theme.textSecondary}; }
  dd { margin: 0; }
  @media (max-width: 900px) { padding: 22px 16px; dl { grid-template-columns: minmax(0, 1fr); gap: 0; } dd + dt { margin-top: 10px; } }
  @media print { padding: 14px 0; }
`;

// « D'après : Patriat 2023… », chaque étude renvoyant à sa référence.
function Source({ text, references, className = 'source' }) {
  return (
    <p className={className}>
      <b>D'après{'\u00a0'}:</b>{' '}
      {linkCitations(text, references).map((part, i) => (
        safeUrl(part.url) ? <a key={i} href={safeUrl(part.url)} target="_blank" rel="noreferrer">{part.text}</a> : <React.Fragment key={i}>{part.text}</React.Fragment>
      ))}
    </p>
  );
}

// Ce que montrent les vignettes, de gauche à droite : « Coronal T1, puis axial T2 ».
const viewsText = (views = []) => {
  const list = views.filter((view, i) => view && view !== views[i - 1]);
  const text = list.join(', puis ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

function SequenceImage({ image, name }) {
  const url = safeUrl(image.url);
  const source = safeUrl(image.source);
  const [broken, setBroken] = useState(false);
  if (!url || broken) return null;
  return (
    <Figure>
      <a className="film" href={url} target="_blank" rel="noreferrer" title="Ouvrir l'image en grand">
        <img src={url} alt={image.caption || name} onError={() => setBroken(true)} />
      </a>
      <figcaption>
        {image.views?.length > 0 && <b>{viewsText(image.views)}</b>}
        {image.caption}
        {(image.credit || image.license) && (
          <small>
            {source ? <a href={source} target="_blank" rel="noreferrer">{image.credit || 'Source'}</a> : image.credit}
            {image.license && `. ${image.license}`}
          </small>
        )}
      </figcaption>
    </Figure>
  );
}

// Les anciens jetons ne donnent que l'identifiant : il suffit pour savoir à qui est le protocole.
function currentUserId() {
  try {
    return JSON.parse(atob(localStorage.getItem('token').split('.')[1])).userId;
  } catch (error) {
    return null;
  }
}

const isMine = (protocol) => Boolean(protocol?.user) && (protocol.user._id || protocol.user) === currentUserId();

/**
 * initial : le protocole tel que la liste le connaît, affiché sans attendre.
 * opened : vrai quand l'adresse désigne ce protocole ; il est alors relu en entier.
 */
export default function ProtocolDetail({ id, initial, opened, onLoaded, onCopied, onRemoved }) {
  const [params, setParams] = useSearchParams();
  const [protocol, setProtocol] = useState(initial?.sequences ? initial : null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const sequenceRefs = useRef({});
  const loaded = useRef(onLoaded);
  loaded.current = onLoaded;

  useEffect(() => {
    if (!opened) return undefined;
    let current = true;
    axios.get(`/protocols/${id}`)
      .then(({ data }) => {
        if (!current) return;
        setProtocol(data);
        setError('');
        noteOpened(`/protocols/view/${id}`, data.title);
        loaded.current?.(data, isMine(data));
      })
      .catch((err) => {
        console.error('Erreur lors du chargement du protocole:', err);
        if (!current) return;
        if (err.response?.status !== 404) { setError('Impossible de charger ce protocole. Recharge la page pour réessayer.'); return; }
        forgetOpened(`/protocols/view/${id}`);
        setProtocol(null);
        setError("Ce protocole n'existe pas, ou il est privé.");
      });
    return () => { current = false; };
  }, [id, opened]);

  if (error) return <Head><ErrorMessage message={error} /></Head>;
  if (!protocol) return <Head><LoadingSpinner /></Head>;

  const all = protocol.sequences || [];
  const versions = versionSummaries(protocol);
  const isOwner = isMine(protocol);
  // « Toutes » n'est proposé que si une séquence manque même à la version la plus complète.
  const fullest = versions.reduce((best, v) => (!best || v.minutes >= best.minutes ? v : best), null);
  const hasExtra = Boolean(fullest) && fullest.count < all.length;
  const asked = params.get('version');
  const active = asked === 'toutes' && hasExtra ? null : versions.find((v) => v.id === asked) || firstVersion(protocol);
  const recommended = recommendedVersion(protocol);
  const onRecommended = Boolean(recommended) && active?.id === recommended.id;
  const shown = sequencesOf(protocol, active?.id);
  const total = formatMinutes(totalOf(shown));
  const optional = formatMinutes(optionalOf(shown));
  const common = shown.filter((s) => !s.onlyIf);
  const extra = shown.filter((s) => s.onlyIf);
  const ordered = [...common, ...extra];
  const numberOf = (sequence) => ordered.indexOf(sequence) + 1;
  const hasPlane = shown.some((s) => s.technicalParameters?.plane);
  const settings = SETTINGS.filter(([key]) => shown.some((s) => s.technicalParameters?.[key]));
  // Une séquence facultative est présentée à part : on dit où elle se place dans l'examen.
  const placeOf = (sequence) => {
    const position = shown.indexOf(sequence);
    if (!shown.slice(position + 1).some((s) => !s.onlyIf)) return '';
    const previous = shown.slice(0, position).filter((s) => !s.onlyIf).pop();
    return previous ? `À faire juste après : ${previous.name}` : 'À faire en premier';
  };
  const setup = protocol.acquisitionParameters || {};
  const contrast = setup.contrast || {};
  const facts = [
    ['Position', setup.position], ['Antenne', setup.coil], ['Champ', setup.fieldStrength], ['Préparation', setup.preparation],
    ['Injection', contrast.used && ([[contrast.agent?.replace(/\.\s*$/, ''), contrast.dose].filter(Boolean).join(', '), contrast.injectionProtocol].filter(Boolean).join('\n') || 'Oui')],
  ].filter(([, value]) => value);

  const choose = (versionId) => {
    const next = new URLSearchParams(params);
    next.set('version', versionId);
    setParams(next, { replace: true });
  };
  const show = async (sequence) => {
    if (active && !(sequence.versions || []).includes(active.id)) {
      const owner = versions.find((v) => (sequence.versions || []).includes(v.id));
      choose(owner ? owner.id : 'toutes');
    }
    // Laisse la séquence apparaître, puis ses images et celles d'au-dessus : en se
    // chargeant pendant la descente, elles feraient s'arrêter trop haut.
    const pause = (delay) => new Promise((resolve) => { setTimeout(resolve, delay); });
    await pause(60);
    const waiting = Object.values(sequenceRefs.current).flatMap((node) => (node ? [...node.querySelectorAll('img')] : [])).filter((img) => !img.complete);
    await Promise.race([pause(1200), Promise.all(waiting.map((img) => new Promise((resolve) => { img.addEventListener('load', resolve); img.addEventListener('error', resolve); })))]);
    sequenceRefs.current[all.indexOf(sequence)]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const copy = async () => {
    try {
      const { data } = await axios.post(`/protocols/${id}/copy`);
      setCopied(true);
      onCopied?.(data?.protocol || data);
    } catch (err) {
      console.error('Erreur lors de la copie:', err);
      say("Le protocole n'a pas pu être copié.", { error: true });
    }
  };
  const approve = async () => {
    setSaving(true);
    try {
      await axios.patch(`/protocols/${id}`, { status: 'Validé' });
      const checked = { ...protocol, status: 'Validé' };
      setProtocol(checked);
      onLoaded?.(checked, true);
      say('Protocole vérifié. Il est maintenant rangé avec les autres.');
    } catch (err) {
      console.error('Erreur lors de la validation:', err);
      say("La vérification n'a pas pu être enregistrée.", { error: true });
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!await ask({ title: `Supprimer « ${protocol.title} » ?`, text: 'Cette action est définitive.', confirm: 'Supprimer', danger: true })) return;
    try {
      await axios.delete(`/protocols/${id}`);
      forgetOpened(`/protocols/view/${id}`);
      onRemoved?.(id);
    } catch (err) {
      console.error('Erreur lors de la suppression:', err);
      say("Le protocole n'a pas pu être supprimé.", { error: true });
    }
  };

  const renderSequence = (s) => {
    const position = all.indexOf(s);
    const settings = Object.keys(PARAMETERS).filter((key) => s.technicalParameters?.[key]);
    const images = (s.images || []).filter((image) => safeUrl(image.url));
    return (
      <Sequence key={s._id || position} data-plain={!images.length} ref={(node) => { sequenceRefs.current[position] = node; }}>
        {s.onlyIf && <p className="only"><span>Seulement si</span> {s.onlyIf}{placeOf(s) && <small>{placeOf(s)}</small>}</p>}
        {images.length > 0 && <div>{images.map((image, n) => <SequenceImage key={image.url || n} image={image} name={s.name} />)}</div>}
        <div className="text">
          <h2><span>{numberOf(s)}</span>{s.name || `Séquence ${position + 1}`}</h2>
          <p className="time">{formatMinutes(parseMinutes(s.duration)) || s.duration}</p>
          {s.justification && <p>{s.justification}</p>}
          {s.description && <p>{s.description}</p>}
          {s.basedOn && <Source text={s.basedOn} references={protocol.references} />}
          {settings.length > 0 && (
            <Settings>
              {settings.map((key) => (
                <div key={key} className={key === 'others' ? 'wide' : undefined}>
                  <dt>{PARAMETERS[key]}</dt>
                  <dd>{withUnit(key, s.technicalParameters[key])}</dd>
                </div>
              ))}
            </Settings>
          )}
        </div>
      </Sequence>
    );
  };

  return (
    <>
      {isOwner && needsReview(protocol) && (
        <Review>
          <p><b>À vérifier.</b> Relis le texte, les images et les réglages. Ce bandeau disparaît quand tu confirmes.</p>
          <Button onClick={approve} disabled={saving}>C'est vérifié</Button>
        </Review>
      )}
      <Head>
        <h1>{protocol.title}</h1>
        {protocol.indication && <p className="indication">{protocol.indication}</p>}
        {all.length > 0 && (
          <>
            <div className="choice">
              {versions.length > 1 && (
                <Segmented
                  label="Version"
                  value={active ? active.id : 'toutes'}
                  onChange={choose}
                  options={[...versions.map((v) => ({ value: v.id, label: v.name })), ...(hasExtra ? [{ value: 'toutes', label: 'Toutes' }] : [])]}
                />
              )}
              {total && <strong>{total}</strong>}
              {optional && <small>{total ? `+ ${optional} si besoin` : `${optional}, si besoin`}</small>}
            </div>
            {(onRecommended || active?.useWhen) && (
              <p className="when">{onRecommended && <b>Version recommandée.</b>} {active.useWhen}</p>
            )}
            {recommended && !onRecommended && (
              <p className="when back"><button type="button" onClick={() => choose(recommended.id)}>Voir la version recommandée{recommended.name && ` : ${recommended.name.toLowerCase()}`}</button></p>
            )}
            <Timeline>
              {[...ordered, ...all.filter((s) => !shown.includes(s))].map((s, i) => (
                <React.Fragment key={s._id || i}>
                  {s === extra[0] && common.length > 0 && <span className="plus" aria-hidden="true">+</span>}
                  <button type="button" tabIndex={-1} data-off={!shown.includes(s)} data-optional={Boolean(s.onlyIf)} style={{ flexGrow: parseMinutes(s.duration) || 1 }} onClick={() => show(s)} aria-label={`Aller à : ${s.name || `séquence ${i + 1}`}`} title={shown.includes(s) ? s.name : `${s.name}, pas dans cette version`}>
                    <span><b>{i + 1}</b><i>{s.name}</i></span>
                  </button>
                </React.Fragment>
              ))}
            </Timeline>
            {shown.length > 0 && (
              <SummaryBox><Summary>
                <thead>
                  <tr>
                    <th className="n" aria-label="Numéro" />
                    <th>Séquence</th>
                    {hasPlane && <th className="wide">Plan</th>}
                    <th className="time">Durée</th>
                    {settings.map(([key, label, unit]) => <th key={key} className="wide">{label}<small>{unit}</small></th>)}
                  </tr>
                </thead>
                <tbody>
                  {ordered.map((s, i) => (
                    <React.Fragment key={s._id || i}>
                      {s === extra[0] && common.length > 0 && <tr className="extra"><td colSpan={settings.length + (hasPlane ? 4 : 3)}>En plus, selon le patient</td></tr>}
                      <tr className={s.onlyIf && 'split'} onClick={() => show(s)}>
                        <td className="n">{i + 1}</td>
                        <th scope="row">
                          <button type="button">{s.name || `Séquence ${i + 1}`}</button>
                          <small className="brief">{briefOf(s.technicalParameters)}</small>
                        </th>
                        {hasPlane && <td className="wide plane">{cellOf('plane', s.technicalParameters?.plane)}</td>}
                        <td className="time">{formatMinutes(parseMinutes(s.duration)) || s.duration}</td>
                        {settings.map(([key]) => <td key={key} className="wide">{cellOf(key, s.technicalParameters?.[key])}</td>)}
                      </tr>
                      {s.onlyIf && <tr className="condition" onClick={() => show(s)}><td /><td colSpan={settings.length + (hasPlane ? 3 : 2)}><em>Seulement si</em> {s.onlyIf}</td></tr>}
                    </React.Fragment>
                  ))}
                </tbody>
              </Summary></SummaryBox>
            )}
            {active?.basedOn && <Source className="when source" text={active.basedOn} references={protocol.references} />}
          </>
        )}
        <Actions>
          {isOwner && <ButtonLink to={`/protocols/edit/${protocol._id}`}>Modifier</ButtonLink>}
          <QuietButton onClick={() => window.print()}>Imprimer</QuietButton>
          {isOwner ? (
            <MoreMenu>
              <button type="button" onClick={copy}>Dupliquer</button>
              <button type="button" className="danger" onClick={remove}>Supprimer</button>
            </MoreMenu>
          ) : <QuietButton onClick={copy} disabled={copied}>{copied ? 'Copié dans mes protocoles' : 'Copier dans mes protocoles'}</QuietButton>}
        </Actions>
        <Meta className="note" items={[
          placeText(protocol),
          protocol.status && ({ Brouillon: 'Brouillon, à relire avant usage', 'En révision': 'À vérifier avant usage' }[protocol.status] || protocol.status),
          !isOwner && protocol.user?.username && `Par ${protocol.user.username}`,
          protocol.updatedAt && `Modifié le ${formatDate(protocol.updatedAt)}`,
        ]} />
      </Head>

      {(protocol.description || facts.length > 0) && (
        <Block>
          <h2>Installation</h2>
          {protocol.description && <p style={{ marginBottom: facts.length ? 16 : 0 }}>{protocol.description}</p>}
          {facts.length > 0 && <dl>{facts.map(([label, value]) => <React.Fragment key={label}><dt>{label}</dt><dd>{value}</dd></React.Fragment>)}</dl>}
        </Block>
      )}

      {common.map(renderSequence)}

      {extra.length > 0 && (
        <Extra>
          <header>
            <h2>En plus, selon le patient</h2>
            <p>{total ? `Pas pour tout le monde. Durée non comptée dans les ${total}.` : 'Pas pour tout le monde.'}</p>
          </header>
          {extra.map(renderSequence)}
        </Extra>
      )}

      {[['Pièges et limites', protocol.limitations], ['Avantages', protocol.advantages], ['Contre-indications', protocol.contraindications]].map(([title, list]) => (
        list && list.length > 0 && (
          <Block key={title}>
            <h2>{title}</h2>
            <ul>{list.map((item, i) => <li key={i}>{item}</li>)}</ul>
          </Block>
        )
      ))}

      {protocol.references && protocol.references.length > 0 && (
        <Block>
          <h2>Références</h2>
          <ol>
            {protocol.references.map((ref, i) => (
              <li key={i}>
                {ref.authors && `${ref.authors.replace(/\.$/, '')}. `}
                {safeUrl(ref.url) ? <a href={safeUrl(ref.url)} target="_blank" rel="noreferrer">{ref.title || ref.url}</a> : ref.title}
                {(ref.journal || ref.year) && `. ${[ref.journal, ref.year].filter(Boolean).join(', ')}`}
              </li>
            ))}
          </ol>
        </Block>
      )}

      {protocol.public && !isOwner && (
        <Block>
          <Actions>
            <RatingStars
              itemId={protocol._id}
              itemType="protocol"
              averageRating={protocol.averageRating}
              ratingsCount={protocol.ratingsCount}
              userRating={protocol.userRating}
              onRatingUpdate={(rating) => setProtocol((prev) => ({ ...prev, ...rating }))}
            />
          </Actions>
        </Block>
      )}
    </>
  );
}
