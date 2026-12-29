import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import styled, { css } from 'styled-components';
import { Tooltip } from 'react-tooltip';
import { AlertTriangle, Eraser, FolderUp, GripVertical, Info, Scissors, Trash2, Undo2, Upload } from 'lucide-react';
import axios from '../utils/axiosConfig';
import { control, dangerControl, primaryControl, quietControl, surface } from './shared/designSystem';
import { buildSeries, cleanName, createSeries, filesFromDrop, filesFromInput, uniqueNames } from '../utils/caseImport';
import { readFiles, renderForUpload, renderItem, renderToFile } from '../utils/dicomImage';
import { WINDOWS } from '../utils/windowing';

const BATCH_SIZE = 10;
const BATCH_PIXELS = 12e6; // une radio pèse vingt coupes de scanner : le serveur garde tout le lot en mémoire
const PREVIEW_HEIGHT = 440;
const HELP_ID = 'aide-import';

const HELP = {
  list: 'Clique sur une séquence pour la voir, ou sur son nom pour le modifier. Glisse la poignée de gauche pour changer l\'ordre. Décoche la case pour ne pas l\'importer.',
  undo: 'Annule ta dernière modification : masque, séparation, coupe retirée, nom, ordre… Clique plusieurs fois pour remonter plus loin.',
  add: 'Ajoute les images d\'un autre dossier à celles déjà affichées, sans rien remplacer.',
  window: 'Choisit le fenêtrage affiché à l\'ouverture du cas, pour toute la séquence. Tu pourras le changer ensuite dans le viewer.',
  mask: 'Trace un rectangle noir sur l\'image, par exemple pour cacher un nom. Il s\'applique à toutes les coupes de la séquence. Pour l\'enlever, clique sur « Annuler l\'action » avant de créer le cas : ensuite, il est définitif.',
  split: 'Coupe la séquence en deux : la coupe affichée et toutes les suivantes partent dans une nouvelle séquence. Aucune image n\'est retirée. Utile quand deux séries sont mélangées. Avance d\'abord jusqu\'à la coupe où commence la deuxième.',
  start: 'La coupe affichée devient la première. Toutes celles d\'avant sont retirées de l\'import.',
  end: 'La coupe affichée devient la dernière. Toutes celles d\'après sont retirées de l\'import.',
  remove: 'Retire de l\'import uniquement la coupe affichée. Le fichier reste sur ton ordinateur.',
  merge: 'Ajoute cette séquence à la fin de celle que tu choisis, pour n\'en faire qu\'une. Pour recoller une séquence séparée, affiche la deuxième partie, puis choisis la première.'
};

// ==================== STYLES ====================

const Panel = styled.section`
  ${surface}
  margin-bottom: 2rem;
  padding: 1.5rem;
  h2 { margin: 0; font-size: 1.05rem; font-weight: 600; }
  /* Le style mobile global retire l'apparence des champs, donc aussi les coches. */
  input[type='checkbox'], input[type='radio'], input[type='range'] {
    appearance: auto;
    min-height: 0;
    padding: 0;
    border: 0;
    accent-color: ${({ theme }) => theme.primary};
  }
  input[type='checkbox'], input[type='radio'] { width: 18px; height: 18px; flex-shrink: 0; }
`;

const DropZone = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  padding: 2.25rem 1rem;
  border: 1.5px dashed ${({ theme, $active }) => ($active ? theme.primary : theme.border)};
  border-radius: 10px;
  background: ${({ theme, $active }) => ($active ? theme.infoLight : theme.cardSecondary)};
  text-align: center;
  transition: border-color 150ms ease, background-color 150ms ease;
  > svg { color: ${({ theme }) => theme.primary}; }
  strong { font-size: 1.05rem; font-weight: 600; }
`;

const Hint = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.textSecondary};
  font-size: 0.85rem;
  line-height: 1.5;
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
`;

const Button = styled.button`${control}`;
const Primary = styled.button`${primaryControl}`;
const Quiet = styled.button`${quietControl}`;
const Danger = styled.button`${dangerControl}`;
const FileLabel = styled.label`
  ${control}
  input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  &:focus-within { outline: 2px solid ${({ theme }) => theme.primary}; outline-offset: 3px; }
`;

const fieldStyle = css`
  min-width: 0;
  padding: 0.45rem 0.6rem;
  border: 1px solid ${({ theme }) => theme.border};
  border-radius: 7px;
  background: ${({ theme }) => theme.inputBackground || theme.background};
  color: ${({ theme }) => theme.text};
  font: inherit;
  font-size: 0.875rem;
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.primary}; outline-offset: 1px; }
`;
const Field = styled.input`${fieldStyle}`;
const Select = styled.select`${fieldStyle}`;

const HelpGroup = styled.span`
  display: inline-flex;
  align-items: center;
  max-width: 100%;
`;

const HelpDot = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 26px;
  min-width: 26px;
  min-height: 26px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: ${({ theme }) => theme.textSecondary};
  cursor: help;
  svg { width: 15px; height: 15px; }
  &:hover, &:focus-visible { color: ${({ theme }) => theme.primary}; }
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.primary}; }
  @media (pointer: coarse) { width: 34px; min-height: 44px; }
`;

const HelpBubble = styled(Tooltip)`
  && {
    z-index: 20;
    width: max-content;
    max-width: min(300px, calc(100vw - 24px));
    padding: 0.6rem 0.75rem;
    border-radius: 8px;
    background: ${({ theme }) => theme.text};
    color: ${({ theme }) => theme.card};
    font-size: 0.8rem;
    font-weight: 400;
    line-height: 1.45;
    text-align: left;
  }
`;

const Notice = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  margin-top: 0.9rem;
  padding: 0.6rem 0.8rem;
  border-radius: 8px;
  background: ${({ theme, $tone }) => ({ error: theme.errorLight, warning: theme.warningLight }[$tone] || theme.cardSecondary)};
  color: ${({ theme }) => theme.text};
  font-size: 0.85rem;
  line-height: 1.45;
  svg { flex-shrink: 0; margin-top: 0.15rem; }
  a { color: ${({ theme }) => theme.primary}; font-weight: 600; }
`;

const Review = styled.div`
  display: grid;
  grid-template-columns: minmax(280px, 5fr) minmax(0, 7fr);
  gap: 1.25rem;
  margin-top: 1.1rem;
  @media (max-width: 960px) { grid-template-columns: minmax(0, 1fr); }
`;

const SeriesList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  max-height: 600px;
  margin: 0;
  padding: 2px;
  overflow-y: auto;
  list-style: none;
`;

const StudyLabel = styled.li`
  padding: 0.5rem 0.25rem 0.1rem;
  color: ${({ theme }) => theme.textSecondary};
  font-size: 0.75rem;
  font-weight: 600;
`;

const SeriesRow = styled.li`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem;
  border: 1px solid ${({ theme, $selected }) => ($selected ? theme.primary : theme.border)};
  border-radius: 8px;
  background: ${({ theme, $selected }) => ($selected ? theme.infoLight : theme.card)};
  box-shadow: ${({ theme, $dropTarget }) => ($dropTarget ? `0 -3px 0 ${theme.primary}` : 'none')};
  cursor: pointer;
  canvas, ${Field}, small { opacity: ${({ $excluded }) => ($excluded ? 0.4 : 1)}; }
  canvas { width: 46px; height: 46px; border-radius: 5px; background: #000; object-fit: contain; flex-shrink: 0; }
  ${Field} { flex: 1; border-color: transparent; background: transparent; font-weight: 500; }
  small { color: ${({ theme }) => theme.textSecondary}; font-size: 0.75rem; white-space: nowrap; }
  > svg { color: ${({ theme }) => theme.warning}; flex-shrink: 0; }
`;

const Grip = styled.button`
  display: flex;
  padding: 0.5rem 0.1rem;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: ${({ theme }) => theme.textLight};
  cursor: grab;
  &:focus-visible { outline: 2px solid ${({ theme }) => theme.primary}; }
`;

const Stage = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 220px;
  border-radius: 8px;
  background: #000;
  color: #d1d5db;
  overflow: hidden;
  font-size: 0.875rem;
  text-align: center;
`;

const Picture = styled.div`
  position: relative;
  touch-action: ${({ $drawing }) => ($drawing ? 'none' : 'auto')};
  cursor: ${({ $drawing }) => ($drawing ? 'crosshair' : 'ns-resize')};
  canvas { display: block; width: 100%; height: 100%; }
`;

const DraftBox = styled.div`
  position: absolute;
  border: 1.5px solid #fbbf24;
  background: rgba(251, 191, 36, 0.25);
  pointer-events: none;
`;

const Footer = styled.div`
  display: grid;
  gap: 0.9rem;
  margin-top: 1.25rem;
  padding-top: 1.25rem;
  border-top: 1px solid ${({ theme }) => theme.border};
  label { display: inline-flex; align-items: center; gap: 0.5rem; font-size: 0.875rem; }
  > div > ${Field} { flex: 1 1 260px; }
`;

const Progress = styled.progress`
  width: 100%;
  height: 8px;
  margin-top: 0.8rem;
  accent-color: ${({ theme }) => theme.primary};
`;

// ==================== SOUS-COMPOSANTS ====================

const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`;

// Le point d'aide est à côté du bouton, pas dedans : il répond aussi quand le bouton est grisé.
function WithHelp({ name, help, children }) {
  return (
    <HelpGroup>
      {children}
      <HelpDot type="button" aria-label={`À quoi sert « ${name} » ?`} data-tooltip-id={HELP_ID} data-tooltip-content={help}>
        <Info />
      </HelpDot>
    </HelpGroup>
  );
}

const middleOf = (items) => items[Math.floor(items.length / 2)];

const copyCanvas = (source, target, maxSize = Infinity) => {
  const ratio = Math.min(1, maxSize / Math.max(source.width, source.height));
  target.width = Math.max(1, Math.round(source.width * ratio));
  target.height = Math.max(1, Math.round(source.height * ratio));
  target.getContext('2d').drawImage(source, 0, 0, target.width, target.height);
};

function Thumbnail({ series }) {
  const canvasRef = useRef(null);
  const { items, window, boxes } = series;
  useEffect(() => {
    let current = true;
    renderItem(middleOf(items), { window, boxes })
      .then(canvas => { if (current && canvasRef.current) copyCanvas(canvas, canvasRef.current, 96); })
      .catch(() => { /* L'aperçu principal affiche déjà l'erreur. */ });
    return () => { current = false; };
  }, [items, window, boxes]);
  return <canvas ref={canvasRef} aria-hidden="true" />;
}

// La saisie reste locale : une frappe ne doit pas créer une étape d'annulation.
function NameField({ value, onCommit }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => {
    const name = cleanName(draft) || value;
    setDraft(name);
    if (name !== value) onCommit(name);
  };
  return (
    <Field
      aria-label="Nom de la séquence"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
    />
  );
}

const pointIn = (event) => {
  const area = event.currentTarget.getBoundingClientRect();
  const clamp = (value) => Math.max(0, Math.min(1, value));
  return { x: clamp((event.clientX - area.left) / area.width), y: clamp((event.clientY - area.top) / area.height) };
};

const boxBetween = (a, b) => ({
  x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y)
});

function Preview({ series, index, onIndex, drawing, onBox }) {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const [ratio, setRatio] = useState(1);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(null);
  const { items, window, boxes } = series;
  const item = items[index];

  useEffect(() => {
    let current = true;
    renderItem(item, { window, boxes })
      .then(canvas => {
        if (!current || !canvasRef.current) return;
        copyCanvas(canvas, canvasRef.current);
        setRatio(canvas.width / canvas.height);
        setError('');
      })
      .catch(reason => { if (current) setError(reason.message || 'Image illisible'); });
    return () => { current = false; };
  }, [item, window, boxes]);

  useEffect(() => {
    const stage = stageRef.current;
    let travel = 0;
    const onWheel = (event) => {
      event.preventDefault();
      travel += event.deltaY;
      const steps = Math.trunc(travel / 40);
      if (!steps) return;
      travel -= steps * 40;
      onIndex(previous => Math.max(0, Math.min(items.length - 1, previous + steps)));
    };
    // React pose la molette en passif : il faut un écouteur natif pour bloquer le défilement de la page.
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [items, onIndex]);

  const draft = drag && boxBetween(drag.from, drag.to);
  return (
    <>
      <Stage ref={stageRef}>
        {error && <p role="alert">{error}</p>}
        <Picture
          $drawing={drawing}
          hidden={Boolean(error)}
          style={{ aspectRatio: ratio, width: `min(100%, ${Math.round(PREVIEW_HEIGHT * ratio)}px)`, display: error ? 'none' : 'block' }}
          onPointerDown={(event) => {
            if (!drawing) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            const point = pointIn(event);
            setDrag({ from: point, to: point });
          }}
          onPointerMove={(event) => {
            if (!drag) return;
            const to = pointIn(event);
            setDrag(previous => previous && { ...previous, to });
          }}
          onPointerUp={() => {
            if (draft?.width > 0.01 && draft.height > 0.005) onBox(draft);
            setDrag(null);
          }}
          onPointerCancel={() => setDrag(null)}
        >
          <canvas ref={canvasRef} aria-label={`Coupe ${index + 1} de ${series.name}`} role="img" />
          {draft && (
            <DraftBox style={{
              left: `${draft.x * 100}%`, top: `${draft.y * 100}%`, width: `${draft.width * 100}%`, height: `${draft.height * 100}%`
            }} />
          )}
        </Picture>
      </Stage>
      <Row style={{ margin: '0.6rem 0', flexWrap: 'nowrap' }}>
        <input
          type="range"
          aria-label="Coupe affichée"
          min={0}
          max={items.length - 1}
          value={index}
          onChange={(event) => onIndex(Number(event.target.value))}
          style={{ flex: 1, minWidth: 0 }}
        />
        <Hint as="span" style={{ whiteSpace: 'nowrap' }}>{index + 1} / {items.length}</Hint>
      </Row>
    </>
  );
}

// ==================== ENVOI ====================

const expectCase = ({ data }) => {
  // axiosConfig transforme les 404 en réponse vide : on la détecte ici.
  if (!data?._id) throw new Error('Cas introuvable');
  return data;
};

const postFiles = (url, fields, files) => {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  Object.entries(files).forEach(([name, list]) => list.forEach(file => form.append(name, file)));
  return axios.post(url, form, { headers: { 'Content-Type': 'multipart/form-data' } }).then(expectCase);
};

// Chaque étape réussie est notée dans `job.completed` : « Reprendre » repart de la première manquante.
const runUpload = async (job, onProgress) => {
  const once = async (key, action) => {
    if (job.completed.has(key)) return;
    await action();
    job.completed.add(key);
  };

  await once('case', async () => {
    if (job.target) {
      job.caseDoc = expectCase(await axios.get(`/cases/${job.target}`));
    } else {
      job.caseDoc = expectCase(await axios.post('/cases', {
        title: job.title, folders: [], images: {}, difficulty: 1, answer: '', clinicalInfo: ''
      }));
    }
    job.needsCover = !job.caseDoc.mainImage;
    job.names = uniqueNames(job.series.map(({ name }) => name), job.caseDoc.folders);
  });

  const url = `/cases/${job.caseDoc._id}`;
  // Après une coupure, le serveur a pu enregistrer un lot sans que la réponse nous parvienne.
  const stored = job.attempts > 1 ? expectCase(await axios.get(url)).images || {} : {};
  let sent = 0;

  // Un seul envoi à la fois : le serveur réécrit la liste d'images du cas à chaque lot.
  for (const [position, series] of job.series.entries()) {
    const folder = job.names[position];
    const largest = Math.max(1, ...series.items.map(({ pixels }) => pixels || 0));
    const batchSize = Math.max(1, Math.min(BATCH_SIZE, Math.floor(BATCH_PIXELS / largest)));

    for (let start = 0; start < series.items.length; start += batchSize) {
      const batch = series.items.slice(start, start + batchSize);
      await once(`images-${position}-${start}`, async () => {
        const prefix = `${job.runId}-${position + 1}-`;
        const fileName = (offset) => `${prefix}${String(start + offset + 1).padStart(4, '0')}`;
        if (stored[folder]?.some(image => image.includes(`/${job.runId}-`) && batch.some((_, offset) => image.includes(`${fileName(offset)}.`)))) return;
        // Une image corrompue ne doit pas bloquer les autres : on la saute et on la signale à la fin.
        const rendered = await Promise.all(batch.map((item, offset) => (
          renderForUpload(item, series, fileName(offset)).catch(() => { job.skipped.add(item); return null; }))));
        const images = rendered.filter(Boolean).map(({ image }) => image);
        const densities = rendered.map(result => result?.density).filter(Boolean);
        if (!images.length) return;
        await once(`folder-${position}`, () => axios.post(`${url}/folders`, { folderName: folder }).then(expectCase));
        await postFiles(`${url}/images`, { folder }, { images, densities });
      });
      sent += batch.length;
      onProgress(sent);
    }

    await once(`cover-${position}`, async () => {
      const readable = series.items.filter(item => !job.skipped.has(item));
      if (!readable.length) return;
      const cover = await renderToFile(middleOf(readable), series, `${job.runId}-${position + 1}-cover`);
      await postFiles(`${url}/folder-main-image`, { folder }, { folderMainImage: [cover] });
      if (job.needsCover) await postFiles(`${url}/main-image`, {}, { mainImage: [cover] });
      job.needsCover = false;
    });
  }
  return expectCase(await axios.get(url));
};

// ==================== COMPOSANT PRINCIPAL ====================

export default function CaseImporter({ selectedCase, onImported }) {
  const [phase, setPhase] = useState('idle'); // idle | reading | review | uploading
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [history, setHistory] = useState([[]]);
  const [selectedId, setSelectedId] = useState(null);
  const [slice, setSlice] = useState(0);
  const [isDrawing, setIsDrawing] = useState(false);
  const [dropTarget, setDropTarget] = useState(null);
  const [notices, setNotices] = useState([]);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [addToSelected, setAddToSelected] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const [imported, setImported] = useState(null);
  const jobRef = useRef(null);
  const draggedId = useRef(null);

  const series = history[history.length - 1];
  const selected = series.find(({ id }) => id === selectedId) || series[0];
  const index = selected ? Math.min(slice, selected.items.length - 1) : 0;
  const included = series.filter(({ excluded }) => !excluded);
  const imageCount = included.reduce((total, { items }) => total + items.length, 0);
  const target = addToSelected ? selectedCase : null;
  const hasStarted = Boolean(jobRef.current);

  // Toute modification invalide la relecture : la case doit être recochée.
  const change = useCallback((update) => {
    setHistory(previous => [...previous.slice(-29), update(previous[previous.length - 1])]);
    setIsChecked(false);
  }, []);
  const updateSelected = (values) => change(list => list.map(entry => (entry.id === selected.id ? { ...entry, ...values } : entry)));

  const select = (id) => {
    setSelectedId(id);
    setSlice(0);
    setIsDrawing(false);
  };

  const reset = useCallback(() => {
    setPhase('idle');
    setHistory([[]]);
    setNotices([]);
    setError('');
    setTitle('');
    setAddToSelected(false);
    setIsChecked(false);
    setIsDrawing(false);
    jobRef.current = null;
  }, []);

  const abandon = () => {
    const partial = jobRef.current?.caseDoc;
    reset();
    // Le cas partiellement envoyé existe : on l'affiche pour pouvoir le compléter ou le supprimer.
    if (partial) axios.get(`/cases/${partial._id}`).then(expectCase).then(onImported).catch(() => {});
  };

  const loadFiles = useCallback(async (filesPromise) => {
    setPhase('reading');
    setProgress({ done: 0, total: 0 });
    setError('');
    setImported(null);
    const back = series.length ? 'review' : 'idle';
    try {
      const files = await filesPromise;
      const { items, unreadable, ignored } = await readFiles(files, (done, total) => setProgress({ done, total }));
      const found = buildSeries(items, series.map(({ name }) => name));
      if (!found.length) {
        setError(unreadable.length
          ? `Aucune image exploitable : ${plural(unreadable.length, 'fichier')} DICOM illisible${unreadable.length > 1 ? 's' : ''}.`
          : 'Aucune image DICOM, JPG ou PNG trouvée dans ce dossier.');
        setPhase(back);
        return;
      }

      const dicomItems = items.filter(({ kind }) => kind === 'dicom');
      const skippedImages = dicomItems.length ? items.length - dicomItems.length : 0;
      setNotices([
        new Set(dicomItems.map(({ patient }) => patient)).size > 1
          && { tone: 'warning', text: 'Ce dossier contient les examens de plusieurs patients. Décoche les séquences en trop.' },
        unreadable.length > 0
          && { tone: 'warning', text: `${plural(unreadable.length, 'fichier')} DICOM illisible${unreadable.length > 1 ? 's' : ''} : ${unreadable.slice(0, 3).join(', ')}${unreadable.length > 3 ? '…' : ''}` },
        ignored + skippedImages > 0
          && { text: `${plural(ignored + skippedImages, 'fichier')} sans rapport avec l'examen ignoré${ignored + skippedImages > 1 ? 's' : ''}.` }
      ].filter(Boolean));
      if (series.length) change(list => [...list, ...found]);
      else setHistory([found]);
      select((found.find(({ excluded }) => !excluded) || found[0]).id);
      setPhase('review');
    } catch (reason) {
      console.error('Lecture du dossier impossible:', reason);
      setError('Impossible de lire ce dossier. Vérifie qu\'il est bien sur ton ordinateur et réessaie.');
      setPhase(back);
    }
  }, [series, change]);

  // Le dépôt fonctionne sur toute la page : à côté de la zone, le navigateur ouvrirait le fichier.
  useEffect(() => {
    const hasFiles = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');
    const canDrop = phase === 'idle' || (phase === 'review' && !hasStarted);
    const onDragOver = (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setIsDragging(canDrop);
    };
    const onDragLeave = (event) => { if (!event.relatedTarget) setIsDragging(false); };
    const onDrop = (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setIsDragging(false);
      if (canDrop) loadFiles(filesFromDrop(event.dataTransfer));
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [phase, hasStarted, loadFiles]);

  useEffect(() => {
    if (phase !== 'uploading') return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [phase]);

  const upload = async () => {
    jobRef.current = jobRef.current || {
      runId: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      target: target?._id,
      series: included,
      completed: new Set(),
      skipped: new Set(),
      attempts: 0
    };
    const job = jobRef.current;
    job.attempts += 1;
    setPhase('uploading');
    setError('');
    setProgress({ done: 0, total: imageCount });
    try {
      const caseDoc = await runUpload(job, (done) => setProgress({ done, total: imageCount }));
      reset();
      setImported({
        id: caseDoc._id,
        title: caseDoc.title,
        images: imageCount - job.skipped.size,
        skipped: [...job.skipped].map(({ path }) => path.split('/').pop())
      });
      onImported(caseDoc);
    } catch (reason) {
      console.error('Import interrompu:', reason);
      const detail = reason.response?.data?.message || reason.message;
      setError(`L'envoi s'est arrêté (${detail}). Rien n'est perdu : « Reprendre » continue là où il s'est arrêté.`);
      setPhase('review');
      if (!job.completed.has('case')) jobRef.current = null;
    }
  };

  const move = (id, destination) => change(list => {
    const from = list.findIndex(entry => entry.id === id);
    const next = [...list];
    const [entry] = next.splice(from, 1);
    next.splice(Math.max(0, Math.min(next.length, destination > from ? destination - 1 : destination)), 0, entry);
    return next;
  });

  const splitHere = () => change(list => list.flatMap(entry => {
    if (entry.id !== selected.id) return [entry];
    const [name] = uniqueNames([entry.name], list.map(other => other.name));
    return [
      { ...entry, items: entry.items.slice(0, index) },
      createSeries({ ...entry, name, items: entry.items.slice(index) })
    ];
  }));

  const mergeInto = (id) => {
    // Les masques des deux séquences sont gardés : en perdre un pourrait révéler un nom de patient.
    change(list => list
      .map(entry => (entry.id === id ? {
        ...entry,
        items: [...entry.items, ...selected.items],
        boxes: [...new Set([...entry.boxes, ...selected.boxes])]
      } : entry))
      .filter(entry => entry.id !== selected.id));
    select(id);
  };

  const removeSlices = (keep) => {
    updateSelected({ items: selected.items.filter((_, position) => keep(position)) });
    setSlice(previous => (keep(0) ? previous : 0));
  };

  const pickers = (
    <Row style={{ justifyContent: 'center' }}>
      <FileLabel>
        <FolderUp /> {series.length ? 'Ajouter un dossier' : 'Choisir un dossier'}
        <input
          type="file"
          webkitdirectory=""
          multiple
          onChange={(event) => {
            const files = filesFromInput(event.target.files);
            event.target.value = '';
            if (files.length) loadFiles(Promise.resolve(files));
          }}
        />
      </FileLabel>
    </Row>
  );

  if (phase === 'reading' || phase === 'uploading') {
    const label = phase === 'reading' ? 'Lecture et tri du dossier' : 'Envoi des images';
    return (
      <Panel aria-live="polite">
        <h2>{label}…</h2>
        <Progress aria-label={label} max={progress.total || 1} value={progress.total ? progress.done : undefined} />
        <Hint>
          {progress.total > 0 && `${progress.done} / ${progress.total}`}
          {phase === 'uploading' && ' · garde cette page ouverte jusqu\'à la fin.'}
        </Hint>
      </Panel>
    );
  }

  if (phase === 'idle') {
    return (
      <Panel>
        <DropZone $active={isDragging}>
          <FolderUp size={30} strokeWidth={1.5} />
          <strong>{isDragging ? 'Lâche le dossier ici' : 'Glisse ici le dossier de ton examen'}</strong>
          <Hint>
            DICOM, JPG ou PNG, sous-dossiers compris : les séquences sont séparées, nommées et triées toutes seules.<br />
            Les noms de patients contenus dans les fichiers DICOM ne quittent pas ton ordinateur.
          </Hint>
          {pickers}
        </DropZone>
        {error && <Notice role="alert" $tone="error"><AlertTriangle size={16} />{error}</Notice>}
        {imported?.skipped.length > 0 && (
          <Notice role="alert" $tone="warning">
            <AlertTriangle size={16} />
            {plural(imported.skipped.length, 'image')} illisible{imported.skipped.length > 1 ? 's' : ''}, non importée{imported.skipped.length > 1 ? 's' : ''} : {imported.skipped.slice(0, 5).join(', ')}{imported.skipped.length > 5 ? '…' : ''}
          </Notice>
        )}
        {imported && (
          <Notice role="status">
            <span>
              « {imported.title} » est prêt, {plural(imported.images, 'image')} ajoutée{imported.images > 1 ? 's' : ''}.{' '}
              <Link to={`/radiology-viewer/${imported.id}`}>Ouvrir dans le viewer</Link>
            </span>
          </Notice>
        )}
      </Panel>
    );
  }

  const studies = new Set(series.map(({ study }) => study));
  const canUpload = imageCount > 0 && isChecked && (target || title.trim());

  return (
    <Panel style={isDragging ? { outline: '2px dashed' } : undefined}>
      <Row style={{ justifyContent: 'space-between' }}>
        <WithHelp name="Liste des séquences" help={HELP.list}>
          <h2>{plural(series.length, 'séquence')} trouvée{series.length > 1 ? 's' : ''}</h2>
        </WithHelp>
        {!hasStarted && (
          <Row>
            <WithHelp name="Annuler l'action" help={HELP.undo}>
              <Quiet type="button" disabled={history.length < 2} onClick={() => { setHistory(previous => previous.slice(0, -1)); setIsChecked(false); }}>
                <Undo2 /> Annuler l'action
              </Quiet>
            </WithHelp>
            <WithHelp name="Ajouter un dossier" help={HELP.add}>{pickers}</WithHelp>
          </Row>
        )}
      </Row>

      {notices.map(({ tone, text }) => (
        <Notice key={text} $tone={tone}>{tone && <AlertTriangle size={16} />}{text}</Notice>
      ))}

      {/* Une fois l'envoi commencé, la liste est figée : « Reprendre » doit renvoyer exactement la même chose. */}
      <Review as="fieldset" disabled={hasStarted} style={{ border: 0, padding: 0, marginInline: 0, minWidth: 0 }}>
        <SeriesList aria-label="Séquences">
          {series.map((entry, position) => (
            <React.Fragment key={entry.id}>
              {studies.size > 1 && entry.study !== series[position - 1]?.study && (
                <StudyLabel>{entry.studyLabel || 'Examen sans titre'}</StudyLabel>
              )}
              <SeriesRow
                $selected={entry.id === selected.id}
                $excluded={entry.excluded}
                $dropTarget={dropTarget === position}
                onClick={() => { if (entry.id !== selected.id) select(entry.id); }}
                onDragOver={(event) => {
                  if (!draggedId.current) return;
                  event.preventDefault();
                  setDropTarget(position);
                }}
                onDrop={(event) => {
                  if (!draggedId.current) return;
                  event.preventDefault();
                  if (draggedId.current !== entry.id) move(draggedId.current, position);
                }}
              >
                <Grip
                  type="button"
                  draggable={!hasStarted}
                  aria-label={`Déplacer ${entry.name} (flèches haut et bas)`}
                  title="Glisser pour réordonner"
                  onDragStart={(event) => {
                    draggedId.current = entry.id;
                    event.dataTransfer.setData('text/plain', entry.name);
                    event.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => { draggedId.current = null; setDropTarget(null); }}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowUp' && position > 0) move(entry.id, position - 1);
                    else if (event.key === 'ArrowDown' && position < series.length - 1) move(entry.id, position + 2);
                    else return;
                    event.preventDefault();
                  }}
                >
                  <GripVertical size={16} />
                </Grip>
                <Thumbnail series={entry} />
                <NameField
                  value={entry.name}
                  onCommit={(name) => change(list => list.map(other => (other.id === entry.id ? { ...other, name } : other)))}
                />
                {entry.risk && <AlertTriangle size={16} aria-label="Nom du patient possible sur l'image" />}
                <small>{entry.items.length} img</small>
                <input
                  type="checkbox"
                  aria-label={`Importer ${entry.name}`}
                  checked={!entry.excluded}
                  onClick={(event) => event.stopPropagation()}
                  onChange={() => change(list => list.map(other => (other.id === entry.id ? { ...other, excluded: !other.excluded } : other)))}
                />
              </SeriesRow>
            </React.Fragment>
          ))}
        </SeriesList>

        <div style={{ minWidth: 0 }}>
          <Preview
            series={selected}
            index={index}
            onIndex={setSlice}
            drawing={isDrawing}
            onBox={(box) => { updateSelected({ boxes: [...selected.boxes, box] }); setIsDrawing(false); }}
          />
          {selected.risk && (
            <Notice $tone="warning" style={{ margin: '0 0 0.6rem' }}>
              <AlertTriangle size={16} />
              {selected.risk === 'high'
                ? 'Capture d\'écran ou rapport de dose : le nom du patient est souvent écrit dans l\'image. Séquence décochée par défaut.'
                : 'Échographie : vérifie le bandeau, le nom du patient y est souvent écrit.'}
            </Notice>
          )}
          <Row>
            {selected.modality === 'CT' && (
              <WithHelp name="Fenêtrage" help={HELP.window}>
                <Select aria-label="Fenêtrage" value={selected.window} onChange={(event) => updateSelected({ window: event.target.value })}>
                  {Object.entries(WINDOWS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
                </Select>
              </WithHelp>
            )}
            <WithHelp name="Masquer une zone" help={HELP.mask}>
              <Button type="button" aria-pressed={isDrawing} onClick={() => setIsDrawing(value => !value)}>
                <Eraser /> {isDrawing ? 'Trace un rectangle sur l\'image' : 'Masquer une zone'}
              </Button>
            </WithHelp>
            {selected.items.length > 1 && (
              <>
                <WithHelp name="Séparer ici" help={HELP.split}>
                  <Button type="button" disabled={index === 0} onClick={splitHere}><Scissors /> Séparer ici</Button>
                </WithHelp>
                <WithHelp name="Commencer ici" help={HELP.start}>
                  <Button type="button" disabled={index === 0} onClick={() => removeSlices(position => position >= index)}>Commencer ici</Button>
                </WithHelp>
                <WithHelp name="Finir ici" help={HELP.end}>
                  <Button type="button" disabled={index === selected.items.length - 1} onClick={() => removeSlices(position => position <= index)}>Finir ici</Button>
                </WithHelp>
                <WithHelp name="Retirer la coupe" help={HELP.remove}>
                  <Danger type="button" onClick={() => removeSlices(position => position !== index)}><Trash2 /> Retirer la coupe</Danger>
                </WithHelp>
              </>
            )}
            {series.length > 1 && (
              <WithHelp name="Fusionner avec…" help={HELP.merge}>
                <Select aria-label="Fusionner avec une autre séquence" value="" onChange={(event) => mergeInto(event.target.value)}>
                  <option value="" disabled>Fusionner avec…</option>
                  {series.filter(({ id }) => id !== selected.id).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </Select>
              </WithHelp>
            )}
          </Row>
        </div>
      </Review>

      <Footer>
        {!hasStarted && (
          <>
            {selectedCase && (
              <Row role="radiogroup" aria-label="Destination">
                <label><input type="radio" checked={!addToSelected} onChange={() => setAddToSelected(false)} /> Nouveau cas</label>
                <label><input type="radio" checked={addToSelected} onChange={() => setAddToSelected(true)} /> Ajouter à « {selectedCase.title} »</label>
              </Row>
            )}
            {!target && (
              <Row>
                <Field aria-label="Titre du cas" placeholder="Titre du cas (ex. Tuberculose)" maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />
              </Row>
            )}
            <label>
              <input type="checkbox" checked={isChecked} onChange={(event) => setIsChecked(event.target.checked)} />
              J'ai vérifié qu'aucun nom de patient n'est visible sur les images ni dans les noms de séquences.
            </label>
          </>
        )}
        {error && <Notice role="alert" $tone="error" style={{ margin: 0 }}><AlertTriangle size={16} />{error}</Notice>}
        <Row>
          <Primary type="button" disabled={!hasStarted && !canUpload} onClick={upload}>
            <Upload /> {hasStarted ? 'Reprendre' : `${target ? 'Ajouter au cas' : 'Créer le cas'} (${plural(included.length, 'séquence')}, ${plural(imageCount, 'image')})`}
          </Primary>
          <Quiet type="button" onClick={abandon}>{hasStarted ? 'Abandonner la suite' : 'Tout annuler'}</Quiet>
        </Row>
      </Footer>
      <HelpBubble id={HELP_ID} opacity={1} globalCloseEvents={{ escape: true, clickOutsideAnchor: true }} />
    </Panel>
  );
}
