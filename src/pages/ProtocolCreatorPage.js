// Écriture d'un protocole : les généralités, les versions, puis les séquences.
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import styled from 'styled-components';
import { ArrowDown, ArrowUp, ChevronRight, Redo2, Undo2 } from 'lucide-react';
import axios from '../utils/axiosConfig';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import { field, iconControl, section, stickyBar } from '../components/shared/designSystem';
import { Actions, DangerButton, Page, PageHead, PrimaryButton, QuietButton, TextButton } from '../components/shared/Page';
import { REGIONS, firstVersion, formatMinutes, parseMinutes, sequencesOf, totalOf } from '../utils/protocolVersions';
import useHistory, { KEYS } from '../utils/useHistory';
import useUnsaved from '../utils/unsaved';
import { say } from '../components/shared/Dialogs';

// Valeurs exactes du schéma MongoDB
const IMAGING_TYPES = ['IRM', 'Scanner', 'Échographie', 'Radiographie', 'Mammographie', 'Médecine Nucléaire', 'Angiographie'];
const STATUSES = ['Brouillon', 'En révision', 'Validé'];
const PARAMETERS = [
  ['plane', 'Plan'], ['TR', 'TR (ms)'], ['TE', 'TE (ms)'], ['TI', 'TI (ms)'], ['FOV', 'FOV (mm)'], ['matrix', 'Matrice'],
  ['sliceThickness', 'Coupe (mm)'], ['spacing', 'Espacement (mm)'], ['flipAngle', 'Angle (°)'], ['NEX', 'NEX'], ['bandwidth', 'Bande passante (Hz/px)'],
];
const LISTS = [
  ['limitations', 'Pièges et limites', 'Ajouter un piège ou une limite'],
  ['advantages', 'Avantages', 'Ajouter un avantage'],
  ['contraindications', 'Contre-indications', 'Ajouter une contre-indication'],
];

const EMPTY = {
  title: '', imagingType: 'IRM', anatomicalRegion: 'Autre', indication: '', description: '',
  versions: [], defaultVersion: '', sequences: [], limitations: [], advantages: [], contraindications: [], references: [],
  status: 'Brouillon', version: '1.0', public: false,
  acquisitionParameters: { fieldStrength: '', coil: '', position: '', preparation: '', contrast: { used: false, agent: '', dose: '', injectionProtocol: '' } },
};

const Form = styled.form`
  max-width: 56rem;
  label { display: grid; gap: 0.35rem; margin-bottom: 1.1rem; }
  label > span { font-weight: 550; }
  label > small { font-size: 0.9375rem; color: ${({ theme }) => theme.textSecondary}; }
  input:not([type='checkbox']), select, textarea { ${field} }
  textarea { min-height: 6rem; resize: vertical; }
  label.check { display: inline-flex; align-items: center; gap: 0.5rem; margin: 0 1.25rem 0.5rem 0; }
  label.check > span { font-weight: 400; }
  input[type='checkbox'] { width: 20px; height: 20px; margin: 0; accent-color: ${({ theme }) => theme.primary}; }
`;

const Section = styled.section`
  ${section}
  > p { margin: 0 0 1rem; color: ${({ theme }) => theme.textSecondary}; max-width: 62ch; }
`;

const Item = styled.div`
  padding: 1.1rem 0 0.6rem;
  border-top: 1px solid ${({ theme }) => theme.border};
  &:first-of-type { border-top: 0; padding-top: 0; }
`;

const Fields = styled.div`
  details { margin: 0.25rem 0 0.9rem; }
  summary { width: fit-content; margin: 0 0 0.75rem -0.6rem; padding: 0.35rem 0.6rem; border-radius: ${({ theme }) => theme.radii.sm}; cursor: pointer; color: ${({ theme }) => theme.primary}; font-weight: 600; &:hover { background: ${({ theme }) => theme.selected}; } }
`;

// Une séquence repliée tient sur une ligne : son nom, sa durée, ses versions.
const Fold = styled.div`
  border-top: 1px solid ${({ theme }) => theme.border};
  &:last-of-type { border-bottom: 1px solid ${({ theme }) => theme.border}; }
  .row { display: flex; align-items: center; gap: 0.25rem; }
  h3 { flex: 1; min-width: 0; margin: 0; font-size: 1rem; }
  .name {
    display: grid;
    grid-template-columns: 20px 1.6rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 0 0.4rem;
    width: 100%;
    min-height: 54px;
    padding: 0.5rem 0.6rem 0.5rem 0.25rem;
    border: 0;
    border-radius: ${({ theme }) => theme.radii.sm};
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    &:hover { background: ${({ theme }) => theme.hover}; }
  }
  .name > svg { width: 18px; height: 18px; color: ${({ theme }) => theme.textSecondary}; transition: transform 0.15s; }
  .name[aria-expanded='true'] > svg { transform: rotate(90deg); }
  .name i, .name small { color: ${({ theme }) => theme.textSecondary}; font-size: 0.9375rem; font-style: normal; font-weight: 450; font-variant-numeric: tabular-nums; }
  .name b { font-weight: 600; overflow-wrap: anywhere; }
  .fields { padding: 0.75rem 0 1rem 2.4rem; }
  @media (max-width: 700px) {
    .name { grid-template-columns: 20px 1.4rem minmax(0, 1fr); small { grid-column: 3; } }
    .fields { padding-left: 0; }
  }
`;

const Small = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
  gap: 0 0.9rem;
  label > span { font-weight: 400; }
`;

const Move = styled(QuietButton)`${iconControl} flex: none;`;

const ImageEdit = styled.div`
  display: grid;
  grid-template-columns: 132px minmax(0, 1fr);
  gap: 1rem;
  padding: 0.75rem 0;
  img, .blank { display: block; width: 132px; height: 132px; object-fit: contain; border-radius: ${({ theme }) => theme.radii.lg}; background: ${({ theme }) => theme.film}; }
  @media (max-width: 560px) { grid-template-columns: minmax(0, 1fr); }
`;

const SaveBar = styled(Actions)`
  ${stickyBar}
  margin-top: 2.5rem;
  > div { display: flex; margin-left: auto; }
`;

// Le champ où l'on écrit : ses lettres tapées à la suite s'annulent ensemble.
const typingIn = () => {
  const element = document.activeElement;
  return element?.matches('textarea, input[type="text"]') ? element : undefined;
};

// Où se trouve ce qui diffère : « sequences-2 », « title »…
const changedPlace = (before, after) => {
  const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  const changed = Object.keys(after).filter((key) => differs(before[key], after[key]));
  // Supprimer une version touche aussi les séquences : c'est la version qu'on montre.
  const key = changed.includes('versions') ? 'versions' : changed[0];
  if (!Array.isArray(after[key])) return [key];
  const index = after[key].findIndex((item, i) => differs(item, before[key]?.[i]));
  return [`${key}-${index < 0 ? after[key].length - 1 : index}`, key];
};

// Une séquence garde la même marque quand on la déplace ; `key` ne part pas au serveur.
const keyOf = (sequence) => sequence._id || sequence.key;

const Text = ({ label, hint, value, onChange, multiline, place, ...rest }) => (
  <label data-place={place}>
    <span>{label}</span>
    {hint && <small>{hint}</small>}
    {multiline
      ? <textarea value={value || ''} onChange={(e) => onChange(e.target.value)} {...rest} />
      : <input type="text" value={value || ''} onChange={(e) => onChange(e.target.value)} {...rest} />}
  </label>
);

const Choose = ({ label, value, options, onChange }) => (
  <label>
    <span>{label}</span>
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  </label>
);

const replaceAt = (list, index, value) => list.map((item, i) => (i === index ? value : item));
const removeAt = (list, index) => list.filter((_, i) => i !== index);
const moveAt = (list, index, step) => {
  const target = index + step;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};
// Une espace après chaque virgule, sauf après la dernière : sinon on ne pourrait plus l'effacer.
const viewsToText = (views = []) => views.map((view, i) => (i && view && !/^\s/.test(view) ? ` ${view}` : view)).join(',');
const isFilled = (s) => [s.name, s.duration, s.onlyIf, s.justification, s.description, s.basedOn, ...Object.values(s.technicalParameters || {})].some((text) => String(text || '').trim()) || (s.images || []).some((image) => image.url);
const newVersionId = (versions) => {
  let n = versions.length + 1;
  while (versions.some((v) => v.id === `v${n}`)) n += 1;
  return `v${n}`;
};

function ProtocolCreatorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEditing = Boolean(id);
  const history = useHistory(EMPTY);
  const { value: data, reset, jump } = history;
  const setData = (update) => history.set(update, typingIn());
  const leaveFreely = useUnsaved(history.dirty);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState([]); // les séquences dépliées
  const toggle = (key) => setOpened((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  useEffect(() => {
    if (!isEditing) return;
    axios.get(`/protocols/${id}`)
      .then(({ data: saved }) => reset({
        ...EMPTY,
        ...saved,
        acquisitionParameters: {
          ...EMPTY.acquisitionParameters,
          ...saved.acquisitionParameters,
          contrast: { ...EMPTY.acquisitionParameters.contrast, ...saved.acquisitionParameters?.contrast },
        },
      }))
      .catch((err) => {
        console.error('Erreur lors du chargement du protocole:', err);
        setMissing(true); // surtout pas un formulaire vide : l'enregistrer effacerait tout
      })
      .finally(() => setLoading(false));
  }, [id, isEditing, reset]);

  // Après un retour, on montre l'endroit modifié s'il est hors de l'écran ou replié.
  useEffect(() => {
    if (!jump) return;
    const names = changedPlace(jump.from, data);
    const sequence = data.sequences[/^sequences-(\d+)$/.exec(names[0])?.[1]];
    const before = sequence && jump.from.sequences.find((s) => keyOf(s) === keyOf(sequence));
    if (before && before !== sequence && JSON.stringify(before) !== JSON.stringify(sequence)) {
      setOpened((prev) => (prev.includes(keyOf(sequence)) ? prev : [...prev, keyOf(sequence)]));
    }
    names.map((name) => document.querySelector(`[data-place="${name}"]`)).find(Boolean)?.scrollIntoView({ block: 'nearest' });
  }, [jump, data]);

  const set = (key, value) => setData((prev) => ({ ...prev, [key]: value }));
  const setSetup = (key, value) => setData((prev) => ({ ...prev, acquisitionParameters: { ...prev.acquisitionParameters, [key]: value } }));
  const setContrast = (key, value) => setSetup('contrast', { ...data.acquisitionParameters.contrast, [key]: value });
  const setSequence = (index, changes) => setData((prev) => ({ ...prev, sequences: replaceAt(prev.sequences, index, { ...prev.sequences[index], ...changes }) }));

  // Une nouvelle version comprend d'abord toutes les séquences : on décoche ensuite.
  const addVersion = () => setData((prev) => {
    const versionId = newVersionId(prev.versions);
    return {
      ...prev,
      versions: [...prev.versions, { id: versionId, name: ['Rapide', 'Idéale'][prev.versions.length] || 'Nouvelle version', useWhen: '', basedOn: '' }],
      sequences: prev.sequences.map((s) => ({ ...s, versions: [...(s.versions || []), versionId] })),
    };
  });

  const removeVersion = (versionId) => setData((prev) => ({
    ...prev,
    versions: prev.versions.filter((v) => v.id !== versionId),
    defaultVersion: prev.defaultVersion === versionId ? '' : prev.defaultVersion,
    sequences: prev.sequences.map((s) => ({ ...s, versions: (s.versions || []).filter((v) => v !== versionId) })),
  }));

  const addSequence = () => {
    const key = `nouvelle-${Date.now()}`;
    setData((prev) => ({
      ...prev,
      sequences: [...prev.sequences, { key, name: '', duration: '', justification: '', description: '', basedOn: '', technicalParameters: {}, images: [], versions: prev.versions.map((v) => v.id) }],
    }));
    toggle(key);
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const clean = (list) => (list || []).filter((item) => item && item.trim());
    const payload = {
      ...data,
      title: data.title.trim() || 'Protocole sans titre',
      sequences: data.sequences
        .filter(isFilled)
        .map(({ key, ...s }, order) => ({ ...s, order, name: (s.name || '').trim() || `Séquence ${order + 1}`, onlyIf: (s.onlyIf || '').trim(), images: (s.images || []).filter((image) => image.url && image.url.trim()).map((image) => ({ ...image, views: clean(image.views).map((view) => view.trim()) })) })),
      references: (data.references || []).filter((ref) => ref.title || ref.url),
      limitations: clean(data.limitations),
      advantages: clean(data.advantages),
      contraindications: clean(data.contraindications),
    };
    try {
      const { data: saved } = isEditing ? await axios.put(`/protocols/${id}`, payload) : await axios.post('/protocols', payload);
      say('Protocole enregistré.');
      leaveFreely();
      navigate(`/protocols/view/${saved._id || id}`);
    } catch (err) {
      console.error('Erreur lors de la sauvegarde:', err);
      // La session expirée et la panne du serveur ont déjà leur message.
      if (![401, 500].includes(err.response?.status)) setError(err.response?.data?.message || "Le protocole n'a pas pu être enregistré. Vérifie ta connexion.");
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner />;
  if (missing) return <ErrorMessage message="Impossible d'ouvrir ce protocole. Il a peut-être été supprimé, ou il est privé." />;

  const setup = data.acquisitionParameters;

  return (
    <Page>
      <PageHead title={isEditing ? 'Modifier le protocole' : 'Nouveau protocole'} />
      <Form onSubmit={save}>
        <Text place="title" label="Titre" value={data.title} onChange={(v) => set('title', v)} />
        <Text place="indication" label="Indication" multiline value={data.indication} onChange={(v) => set('indication', v)} />
        <Choose label="Imagerie" value={data.imagingType} options={IMAGING_TYPES} onChange={(v) => set('imagingType', v)} />
        <Choose label="Région" value={data.anatomicalRegion} options={[...REGIONS, 'Autre']} onChange={(v) => set('anatomicalRegion', v)} />
        <Text place="description" label="Contexte" hint="Ce que l'examen doit trancher, en quelques lignes." multiline value={data.description} onChange={(v) => set('description', v)} />

        <Section data-place="versions">
          <h2>Versions</h2>
          <p>Facultatif. Par exemple une version rapide avec l'indispensable et une version idéale. Chaque séquence dit ensuite à quelles versions elle appartient.</p>
          {data.versions.map((version, i) => (
            <Item key={version.id} data-place={`versions-${i}`}>
              <Text label="Nom de la version" value={version.name} onChange={(v) => set('versions', replaceAt(data.versions, i, { ...version, name: v }))} />
              <Text label="Quand la choisir" multiline value={version.useWhen} onChange={(v) => set('versions', replaceAt(data.versions, i, { ...version, useWhen: v }))} />
              <Text label="D'après quelle étude" hint="Auteur et année, comme « Hermans 2011 » : le lien se fait seul si l'étude est dans les références." multiline value={version.basedOn} onChange={(v) => set('versions', replaceAt(data.versions, i, { ...version, basedOn: v }))} />
              <Actions>
                <span>Durée actuelle : {formatMinutes(Math.round(totalOf(sequencesOf(data, version.id)))) || 'aucune'}</span>
                <DangerButton onClick={() => removeVersion(version.id)}>Supprimer cette version</DangerButton>
              </Actions>
            </Item>
          ))}
          <TextButton onClick={addVersion} style={{ marginTop: '0.75rem' }}>Ajouter une version</TextButton>
          {data.versions.length > 1 && (
            <label data-place="defaultVersion" style={{ marginTop: '1rem' }}>
              <span>Version recommandée</span>
              <small>Elle s'ouvre en premier et la page dit qu'elle est recommandée.</small>
              <select value={data.defaultVersion || ''} onChange={(e) => set('defaultVersion', e.target.value)}>
                <option value="">Aucune ({firstVersion({ ...data, defaultVersion: '' })?.name || 'sans nom'} s'ouvre en premier)</option>
                {data.versions.map((v) => <option key={v.id} value={v.id}>{v.name || 'Version sans nom'}</option>)}
              </select>
            </label>
          )}
        </Section>

        <Section data-place="sequences">
          <h2>Séquences</h2>
          {data.sequences.map((s, i) => {
            const open = opened.includes(keyOf(s));
            const name = s.name || 'Nouvelle séquence';
            const included = data.versions.filter((v) => (s.versions || []).includes(v.id));
            const note = [
              formatMinutes(parseMinutes(s.duration)) || s.duration,
              s.onlyIf && 'facultative',
              data.versions.length > 0 && (included.length === data.versions.length ? 'toutes les versions' : included.map((v) => v.name || 'sans nom').join(', ') || 'aucune version'),
            ].filter(Boolean).join(', ');
            return (
              <Fold key={keyOf(s) || i} data-place={`sequences-${i}`}>
                <div className="row">
                  <h3>
                    <button type="button" className="name" aria-expanded={open} onClick={() => toggle(keyOf(s))}>
                      <ChevronRight aria-hidden="true" /><i>{i + 1}</i><b>{name}</b><small>{note}</small>
                    </button>
                  </h3>
                  <Move disabled={i === 0} aria-label={`Monter : ${name}`} title="Monter" onClick={() => set('sequences', moveAt(data.sequences, i, -1))}><ArrowUp /></Move>
                  <Move disabled={i === data.sequences.length - 1} aria-label={`Descendre : ${name}`} title="Descendre" onClick={() => set('sequences', moveAt(data.sequences, i, 1))}><ArrowDown /></Move>
                </div>
                {open && (
                  <Fields className="fields">
                    <Text label="Nom" autoFocus={!s.name} value={s.name} onChange={(v) => setSequence(i, { name: v })} />
                    <Text label="Durée" hint="Par exemple 3 min 30" value={s.duration} onChange={(v) => setSequence(i, { duration: v })} />
                    <Text label="Seulement si" hint="À remplir pour une séquence facultative, par exemple « dos opéré, fièvre ou cancer ». Sa durée ne compte alors plus dans le total." value={s.onlyIf} onChange={(v) => setSequence(i, { onlyIf: v })} />
                    {data.versions.length > 0 && (
                      <div role="group" aria-label="Versions qui comprennent cette séquence">
                        {data.versions.map((version) => {
                          const on = (s.versions || []).includes(version.id);
                          return (
                            <label key={version.id} className="check">
                              <input type="checkbox" checked={on} onChange={() => setSequence(i, { versions: on ? s.versions.filter((v) => v !== version.id) : [...(s.versions || []), version.id] })} />
                              <span>{version.name || 'Version sans nom'}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                    <Text label="Justification" hint="Ce qu'elle apporte que les autres n'apportent pas." multiline value={s.justification} onChange={(v) => setSequence(i, { justification: v })} />
                    <Text label="Réalisation" hint="Orientation des coupes, couverture, astuces." multiline value={s.description} onChange={(v) => setSequence(i, { description: v })} />
                    <Text label="D'après quelle étude" hint="Auteur et année, comme « Hermans 2011 » : le lien se fait seul si l'étude est dans les références." multiline value={s.basedOn} onChange={(v) => setSequence(i, { basedOn: v })} />
                    <details>
                      <summary>Réglages techniques</summary>
                      <Small>
                        {PARAMETERS.map(([key, label]) => (
                          <Text key={key} label={label} value={s.technicalParameters?.[key]} onChange={(v) => setSequence(i, { technicalParameters: { ...s.technicalParameters, [key]: v } })} />
                        ))}
                      </Small>
                      <Text label="À noter" value={s.technicalParameters?.others} onChange={(v) => setSequence(i, { technicalParameters: { ...s.technicalParameters, others: v } })} />
                    </details>
                    <details>
                      <summary>Images{(s.images || []).length > 0 && ` (${s.images.length})`}</summary>
                      {(s.images || []).map((image, n) => {
                        const change = (changes) => setSequence(i, { images: replaceAt(s.images, n, { ...image, ...changes }) });
                        return (
                          <ImageEdit key={n}>
                            {image.url ? <img src={image.url} alt="" /> : <span className="blank" />}
                            <div>
                              <Text label="Adresse de l'image" value={image.url} onChange={(v) => change({ url: v })} />
                              <Text label="Ce qu'elle montre" hint="Plan et contraste de chaque vignette, de gauche à droite, séparés par une virgule : « coronal T1, axial T2 FS »." value={viewsToText(image.views)} onChange={(v) => change({ views: v ? v.split(',') : [] })} />
                              <Text label="Légende" value={image.caption} onChange={(v) => change({ caption: v })} />
                              <Text label="Auteurs, revue, année" value={image.credit} onChange={(v) => change({ credit: v })} />
                              <Text label="Licence" value={image.license} onChange={(v) => change({ license: v })} />
                              <Text label="Lien vers la source" value={image.source} onChange={(v) => change({ source: v })} />
                              <DangerButton onClick={() => setSequence(i, { images: removeAt(s.images, n) })}>Retirer cette image</DangerButton>
                            </div>
                          </ImageEdit>
                        );
                      })}
                      <TextButton onClick={() => setSequence(i, { images: [...(s.images || []), { url: '', caption: '', credit: '', license: '', source: '' }] })}>Ajouter une image</TextButton>
                    </details>
                    <DangerButton onClick={() => set('sequences', removeAt(data.sequences, i))}>Supprimer la séquence</DangerButton>
                  </Fields>
                )}
              </Fold>
            );
          })}
          <TextButton onClick={addSequence} style={{ marginTop: '0.75rem' }}>Ajouter une séquence</TextButton>
          {data.versions.length === 0 && data.sequences.length > 0 && <p style={{ marginTop: '0.75rem' }}>Durée totale : {formatMinutes(Math.round(totalOf(data.sequences))) || 'non précisée'}</p>}
        </Section>

        <Section data-place="acquisitionParameters">
          <h2>Installation</h2>
          <Text label="Position" value={setup.position} onChange={(v) => setSetup('position', v)} />
          <Text label="Antenne" value={setup.coil} onChange={(v) => setSetup('coil', v)} />
          <Text label="Champ" value={setup.fieldStrength} onChange={(v) => setSetup('fieldStrength', v)} />
          <Text label="Préparation" multiline value={setup.preparation} onChange={(v) => setSetup('preparation', v)} />
          <label className="check">
            <input type="checkbox" checked={Boolean(setup.contrast.used)} onChange={(e) => setContrast('used', e.target.checked)} />
            <span>Injection de produit de contraste</span>
          </label>
          {setup.contrast.used && (
            <>
              <Text label="Produit" value={setup.contrast.agent} onChange={(v) => setContrast('agent', v)} />
              <Text label="Dose" value={setup.contrast.dose} onChange={(v) => setContrast('dose', v)} />
              <Text label="Déroulement de l'injection" multiline value={setup.contrast.injectionProtocol} onChange={(v) => setContrast('injectionProtocol', v)} />
            </>
          )}
        </Section>

        {LISTS.map(([key, title, add]) => (
          <Section key={key} data-place={key}>
            <h2>{title}</h2>
            {(data[key] || []).map((item, i) => (
              <Item key={i} data-place={`${key}-${i}`}>
                <textarea aria-label={`${title}, ${i + 1}`} value={item} onChange={(e) => set(key, replaceAt(data[key], i, e.target.value))} style={{ minHeight: '3.5rem' }} />
                <DangerButton onClick={() => set(key, removeAt(data[key], i))}>Supprimer</DangerButton>
              </Item>
            ))}
            <TextButton onClick={() => set(key, [...(data[key] || []), ''])}>{add}</TextButton>
          </Section>
        ))}

        <Section data-place="references">
          <h2>Références</h2>
          {(data.references || []).map((ref, i) => {
            const change = (changes) => set('references', replaceAt(data.references, i, { ...ref, ...changes }));
            return (
              <Item key={i} data-place={`references-${i}`}>
                <Text label="Titre" value={ref.title} onChange={(v) => change({ title: v })} />
                <Text label="Auteurs" value={ref.authors} onChange={(v) => change({ authors: v })} />
                <Text label="Revue" value={ref.journal} onChange={(v) => change({ journal: v })} />
                <Text label="Année" inputMode="numeric" value={ref.year ? String(ref.year) : ''} onChange={(v) => change({ year: Number(v.replace(/\D/g, '').slice(0, 4)) || undefined })} />
                <Text label="Lien" value={ref.url} onChange={(v) => change({ url: v })} />
                <DangerButton onClick={() => set('references', removeAt(data.references, i))}>Supprimer</DangerButton>
              </Item>
            );
          })}
          <TextButton onClick={() => set('references', [...(data.references || []), {}])}>Ajouter une référence</TextButton>
        </Section>

        <Section>
          <h2>Publication</h2>
          <Choose label="Statut" value={data.status || 'Brouillon'} options={STATUSES} onChange={(v) => set('status', v)} />
          <Text label="Numéro de version" value={data.version} onChange={(v) => set('version', v)} />
          <label className="check">
            <input type="checkbox" checked={Boolean(data.public)} onChange={(e) => set('public', e.target.checked)} />
            <span>Partager avec les autres utilisateurs</span>
          </label>
          <p>Un protocole partagé n'apparaît dans la liste commune qu'une fois son statut passé à « Validé ».</p>
        </Section>

        {error && <ErrorMessage message={error} />}
        <SaveBar>
          <PrimaryButton type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</PrimaryButton>
          <QuietButton onClick={() => navigate(isEditing ? `/protocols/view/${id}` : '/protocols/personal')}>Fermer</QuietButton>
          <div>
            <QuietButton onClick={history.undo} disabled={!history.canUndo} aria-label="Annuler la dernière modification" title={`Annuler (${KEYS.undo})`}><Undo2 /></QuietButton>
            <QuietButton onClick={history.redo} disabled={!history.canRedo} aria-label="Rétablir" title={`Rétablir (${KEYS.redo})`}><Redo2 /></QuietButton>
          </div>
        </SaveBar>
      </Form>
    </Page>
  );
}

export default ProtocolCreatorPage;
