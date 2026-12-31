// « Importer et gérer » : créer un cas, y ranger ses séries, compléter ses fiches.
import React, { memo, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DragDropContext, Draggable, Droppable } from 'react-beautiful-dnd';
import styled from 'styled-components';
import axios from '../utils/axiosConfig';
import { ask } from '../components/shared/Dialogs';
import useUnsaved from '../utils/unsaved';
import CaseImporter from '../components/CaseImporter';
import { CaseMarks, caseImage } from '../components/CaseSheet';
import { caseName } from '../utils/caseList';
import { normalize } from '../utils/tagFilters';
import LoadingSpinner from '../components/LoadingSpinner';
import DifficultyRating from '../components/shared/DifficultyRating';
import Picture from '../components/shared/Picture';
import TagEditor from '../components/shared/TagEditor';
import { control, field, quietControl, section, sectionTitle } from '../components/shared/designSystem';
import {
  Actions, Button, Count, DangerButton, Meta, MoreMenu, Notice, Page, PageHead, Pager, PrimaryButton, QuietButton,
  QuietLink, Row, RowTitle, Rows, SearchField, TextButton, plural,
} from '../components/shared/Page';
import TutorialOverlay from './TutorialOverlay';

const Section = styled.section`
  ${section}
  scroll-margin-top: calc(var(--sticky-top) + 8px);
  h3 { margin: 0; font-size: 1.0625rem; }
`;

const InlineForm = styled.form`
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.6rem;
  margin-bottom: 1.1rem;
  label { display: grid; gap: 0.35rem; flex: 0 1 26rem; min-width: 0; font-weight: 550; }
  > button { min-height: 42px; }
  input, select { ${field} }
`;

const Pair = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
  gap: 0 2.5rem;
  > form, > div { margin-bottom: 0.5rem; }
  label { flex: 1 1 14rem; }
`;

const FileLabel = styled.label`
  ${control}
  position: relative;
  &.quiet { ${quietControl} }
  &:focus-within { outline: 2px solid ${({ theme }) => theme.action}; outline-offset: 2px; }
  input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font-size: 0; }
`;

const FolderBlock = styled.div`
  padding: 1rem 0;
  border-top: 1px solid ${({ theme }) => theme.border};
  > ${Actions} { margin: 0.25rem 0 0.75rem -0.6rem; }
`;

const Strip = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 0.5rem;
`;

const Thumb = styled.div`
  width: 112px;
  img { display: block; width: 112px; height: 112px; object-fit: contain; border-radius: ${({ theme }) => theme.radii.lg}; background: ${({ theme }) => theme.film}; cursor: zoom-in; }
  .missing { display: grid; place-items: center; width: 112px; height: 112px; padding: 8px; border-radius: ${({ theme }) => theme.radii.lg}; background: ${({ theme }) => theme.segment}; color: ${({ theme }) => theme.textSecondary}; font-size: 0.875rem; text-align: center; }
  ${DangerButton} { width: 100%; font-size: 0.90625rem; }
`;

const CaseRow = styled(Row)`
  display: grid;
  grid-template-columns: 132px minmax(0, 1fr);
  gap: 0 1.25rem;
  margin-bottom: 0.25rem;
  .number { margin-right: 0.5rem; color: ${({ theme }) => theme.textSecondary}; font-weight: 550; }
  .missing { display: grid; place-items: center; padding: 6px; background: ${({ theme }) => theme.segment}; color: ${({ theme }) => theme.textSecondary}; font-size: 0.875rem; text-align: center; }
  .thumb:not(.missing) { background: ${({ theme }) => theme.film}; }
  .thumb { width: 132px; height: 132px; object-fit: cover; border-radius: ${({ theme }) => theme.radii.xl}; }
  .marks { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.25rem; margin: 0.4rem 0 0.35rem; > * { margin: 0; } }
  ${Actions} { margin-top: 0.4rem; }
  @media (max-width: 560px) {
    grid-template-columns: 72px minmax(0, 1fr);
    gap: 0 0.9rem;
    .thumb { width: 72px; height: 72px; }
  }
`;

const EditBox = styled.div`
  max-width: 44rem;
  margin: 0.15rem 0;
  textarea { ${field} min-height: 5.5rem; resize: vertical; }
  p { margin: 0; white-space: pre-line; }
  span { color: ${({ theme }) => theme.textSecondary}; }
`;

const Lightbox = styled.div`
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: flex;
  flex-direction: column;
  background: #000;
  color: #fff;
  > img { flex: 1; min-height: 0; width: 100%; object-fit: contain; }
  > div { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; padding: 0.75rem 1rem; }
  span { margin-left: 0.5rem; color: #c3c9cf; }
  button { min-height: 40px; padding: 0 1rem; border: 0; border-radius: ${({ theme }) => theme.radii.button}; background: #22272c; color: #fff; font: inherit; font-weight: 550; cursor: pointer; &:hover { background: #333a41; } }
`;

const Busy = styled.div`
  position: fixed;
  left: 50%;
  bottom: 28px;
  z-index: 1100;
  transform: translateX(-50%);
  padding: 0 1.25rem;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.navActive};
  p { padding: 0.75rem 0; color: ${({ theme }) => theme.navActiveText}; }
`;

const Help = styled.section`
  margin-top: 3rem;
  h2 { ${sectionTitle} }
  iframe { display: block; width: 100%; max-width: 720px; aspect-ratio: 16 / 9; border: 0; border-radius: ${({ theme }) => theme.radii.xl}; background: ${({ theme }) => theme.film}; }
`;

// Texte modifiable sur place (réponse, contexte clinique).
function EditableText({ label, value, onSave }) {
  const [draft, setDraft] = useState(null);
  if (draft === null) {
    return (
      <EditBox>
        <p><span>{label} : </span>{value || 'non renseigné'} <QuietButton onClick={() => setDraft(value || '')}>Modifier</QuietButton></p>
      </EditBox>
    );
  }
  return (
    <EditBox>
      <label>
        <span>{label}</span>
        <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} />
      </label>
      <Actions>
        <TextButton onClick={() => { onSave(draft); setDraft(null); }}>Enregistrer</TextButton>
        <QuietButton onClick={() => setDraft(null)}>Annuler</QuietButton>
      </Actions>
    </EditBox>
  );
}

// Images déjà enregistrées d'une série : on les réordonne en les glissant.
const FolderGallery = memo(({ folder, images, onOpen, onDelete, onReorder }) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleDragEnd = ({ source, destination }) => {
    if (!destination) return;
    const reordered = Array.from(images);
    const [moved] = reordered.splice(source.index, 1);
    reordered.splice(destination.index, 0, moved);
    onReorder(folder, reordered);
  };

  return (
    <>
      <QuietButton onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen}>
        {isOpen ? 'Masquer les images' : `Voir et ordonner les ${plural(images.length, 'image')}`}
      </QuietButton>
      {isOpen && (
        <DragDropContext onDragEnd={handleDragEnd}>
          <Droppable droppableId={folder} direction="horizontal">
            {(list) => (
              <Strip {...list.droppableProps} ref={list.innerRef}>
                {images.map((image, index) => (
                  <Draggable key={`${folder}-${index}`} draggableId={`${folder}-${index}`} index={index}>
                    {(item, snapshot) => (
                      <Thumb ref={item.innerRef} {...item.draggableProps} {...item.dragHandleProps} style={{ ...item.draggableProps.style, opacity: snapshot.isDragging ? 0.6 : 1 }}>
                        <Picture src={image} alt={`${folder}, image ${index + 1}`} onClick={() => onOpen(folder, index)} />
                        <DangerButton onClick={() => onDelete(folder, image)}>Supprimer</DangerButton>
                      </Thumb>
                    )}
                  </Draggable>
                ))}
                {list.placeholder}
              </Strip>
            )}
          </Droppable>
        </DragDropContext>
      )}
    </>
  );
});

// Captures prises sur le site : à refaire si ces écrans changent.
const tutorialSteps = [
  {
    title: "Déposer l'examen",
    image: '/tutorials/cas-1.webp',
    description: "Glisse le dossier de l'examen dans la zone, ou choisis-le avec le bouton. Les séquences sont séparées, nommées et triées toutes seules. Les noms de patients contenus dans les fichiers DICOM ne quittent pas ton ordinateur."
  },
  {
    title: 'Vérifier les séquences',
    image: '/tutorials/cas-2.webp',
    description: "Décoche ce que tu ne veux pas garder, et clique sur le nom d'une séquence pour le changer. Si un nom de patient est écrit dans l'image, cache-le avec « Masquer une zone ». Donne ensuite un titre, coche la case de vérification, puis clique sur « Créer le cas »."
  },
  {
    title: 'Compléter le cas',
    image: '/tutorials/cas-3.webp',
    description: "Plus bas sur la page, indique la difficulté, la réponse et le contexte clinique. La fiche sert à expliquer la pathologie en quelques lignes, avec une ou deux images clés. Le menu « … » permet de partager le cas."
  },
  {
    title: "S'entraîner",
    image: '/tutorials/cas-4.webp',
    description: "Dans « Mes cas », les cas sont numérotés : leur titre ne dévoile pas le diagnostic. Avec « Réponse », écris ce que tu vois, découvre la solution, puis marque le cas « Trouvé » ou « À revoir ». Les flèches passent au cas suivant, et le bouton « ? » montre tous les raccourcis."
  }
];

function CasesPage() {
  const [cases, setCases] = useState([]);
  const [selectedCase, setSelectedCase] = useState(null);
  const [newCaseTitle, setNewCaseTitle] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [newImages, setNewImages] = useState({});
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(null);
  const [currentFolder, setCurrentFolder] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 24;
  const [showTutorial, setShowTutorial] = useState(false);

  // Tous les cas d'un coup, sans leurs images : la recherche les couvre tous. Les images viennent avec le cas choisi.
  useEffect(() => {
    setIsLoading(true);
    axios.get('/cases/my?light=1')
      .then(({ data }) => setCases(data.cases))
      .catch((error) => {
        console.error('Erreur détaillée lors de la récupération des cas:', error);
        setError('Impossible de charger tes cas. Recharge la page pour réessayer.');
      })
      .finally(() => setIsLoading(false));
  }, []);

  // « Images et séries », depuis Mes cas, ouvre directement le cas voulu.
  const [params] = useSearchParams();
  const wanted = params.get('cas');
  useEffect(() => { if (wanted) reopen(wanted); }, [wanted]);

  const handleImageUpload = useCallback((event, folder) => {
    const files = Array.from(event.target.files);
    setNewImages(prev => ({
      ...prev,
      [folder]: [
        ...(prev[folder] || []),
        ...files.map(file => ({
          file,
          preview: URL.createObjectURL(file)
        }))
      ]
    }));
  }, []);

  const loadCase = useCallback(async (id) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await axios.get(`/cases/${id}`);
      setSelectedCase(response.data);
      setCases(prevCases => prevCases.map(c => c._id === id ? response.data : c));
    } catch (error) {
      setError('Erreur lors du chargement du cas');
      console.error('Erreur lors du chargement du cas:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleImageClick = useCallback((folder, index) => {
    setSelectedImage(selectedCase.images[folder][index]);
    setSelectedImageIndex(index);
    setCurrentFolder(folder);
  }, [selectedCase]);

  const closeImage = useCallback(() => {
    setSelectedImage(null);
    setSelectedImageIndex(null);
    setCurrentFolder(null);
  }, []);

  const navigateImage = useCallback((direction) => {
    if (!currentFolder || selectedImageIndex === null || !selectedCase || !selectedCase.images) return;
    const images = selectedCase.images[currentFolder];
    let newIndex = selectedImageIndex + direction;
    if (newIndex < 0) newIndex = images.length - 1;
    if (newIndex >= images.length) newIndex = 0;
    setSelectedImage(images[newIndex]);
    setSelectedImageIndex(newIndex);
  }, [currentFolder, selectedImageIndex, selectedCase]);

  const removeImage = useCallback((folder, index) => {
    setNewImages(prev => ({
      ...prev,
      [folder]: prev[folder].filter((_, i) => i !== index)
    }));
  }, []);

  const addNewCase = useCallback(async () => {
    let sanitizedTitle = newCaseTitle.trim();
    if (sanitizedTitle.toLowerCase().startsWith('rifim/')) {
      sanitizedTitle = sanitizedTitle.substring('rifim/'.length);
    }
    if (sanitizedTitle === '') return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await axios.post(`/cases`, { 
        title: sanitizedTitle,
        folders: [],
        images: {},
        difficulty: 1,
        answer: '',
        clinicalInfo: ''
      });
      setCases(prevCases => [response.data, ...prevCases]);
      setNewCaseTitle('');
      setSelectedCase(response.data);
    } catch (error) {
      setError('Erreur lors de l\'ajout d\'un nouveau cas');
      console.error('Erreur lors de l\'ajout d\'un nouveau cas:', error);
    } finally {
      setIsLoading(false);
    }
  }, [newCaseTitle]);

  const handleImported = useCallback((importedCase) => {
    setCases(prevCases => [importedCase, ...prevCases.filter(c => c._id !== importedCase._id)]);
    setSelectedCase(importedCase);
  }, []);

  const addNewFolder = useCallback(async () => {
    if (!selectedCase || newFolderName.trim() === '') return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await axios.post(`/cases/${selectedCase._id}/folders`, { folderName: newFolderName });
      setCases(prevCases => prevCases.map(c => c._id === selectedCase._id ? response.data : c));
      setSelectedCase(response.data);
      setNewFolderName('');
    } catch (error) {
      setError('Erreur lors de l\'ajout d\'un nouveau dossier');
      console.error('Erreur lors de l\'ajout d\'un nouveau dossier:', error);
    } finally {
      setIsLoading(false);
    }
  }, [selectedCase, newFolderName]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (selectedImage) {
        if (event.key === 'ArrowLeft') {
          navigateImage(-1);
        } else if (event.key === 'ArrowRight') {
          navigateImage(1);
        } else if (event.key === 'Escape') {
          closeImage();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedImage, navigateImage, closeImage]);

  const addImagesToCase = useCallback(async () => {
    if (!selectedCase) return;
    setIsLoading(true);
    setError(null);
    try {
      for (const [folder, images] of Object.entries(newImages)) {
        const formData = new FormData();
        images.forEach((image, index) => {
          formData.append('images', image.file);
        });
        formData.append('folder', folder);
  
  
        const response = await axios.post(`/cases/${selectedCase._id}/images`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }
      const updatedCase = await axios.get(`/cases/${selectedCase._id}`);
      setCases(prevCases => prevCases.map(c => c._id === selectedCase._id ? updatedCase.data : c));
      setSelectedCase(updatedCase.data);
      setNewImages({});
    } catch (error) {
      console.error('Erreur détaillée lors de l\'ajout des images:', error.response?.data || error.message);
      setError('Erreur lors de l\'ajout des images au cas');
    } finally {
      setIsLoading(false);
    }
  }, [selectedCase, newImages]);
  
  const setMainImage = useCallback(async (event) => {
    const file = event.target.files[0];
    if (file && selectedCase) {
      setIsLoading(true);
      setError(null);
      try {
        const formData = new FormData();
        formData.append('mainImage', file);
        const response = await axios.post(`/cases/${selectedCase._id}/main-image`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        setCases(prevCases => prevCases.map(c => c._id === selectedCase._id ? response.data : c));
        setSelectedCase(response.data);
      } catch (error) {
        setError('Erreur lors de la définition de l\'image principale');
        console.error('Erreur lors de la définition de l\'image principale:', error);
      } finally {
        setIsLoading(false);
      }
    }
  }, [selectedCase]);
  
  const setFolderMainImage = useCallback(async (event, folder) => {
    const file = event.target.files[0];
    if (file && selectedCase) {
      setIsLoading(true);
      setError(null);
      try {
        const formData = new FormData();
        formData.append('folderMainImage', file);
        formData.append('folder', folder);
        const response = await axios.post(`/cases/${selectedCase._id}/folder-main-image`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
  
        setCases(prevCases => prevCases.map(c => 
          c._id === selectedCase._id 
            ? response.data
            : c
        ));
  
        setSelectedCase(response.data);
  
      } catch (error) {
        setError('Erreur lors de la définition de l\'image principale du dossier');
        console.error('Erreur lors de la définition de l\'image principale du dossier:', error);
      } finally {
        setIsLoading(false);
      }
    }
  }, [selectedCase]);
  
  const deleteFolder = useCallback(async (folder) => {
    if (await ask({ title: `Supprimer la série « ${folder} » ?`, text: 'Ses images seront effacées, sans retour possible.', confirm: 'Supprimer la série', danger: true })) {
      try {
        await axios.delete(`/cases/${selectedCase._id}/folders/${encodeURIComponent(folder)}`);
        const updatedCase = await axios.get(`/cases/${selectedCase._id}`);
        setCases(prevCases => prevCases.map(c => c._id === selectedCase._id ? updatedCase.data : c));
        setSelectedCase(updatedCase.data);
      } catch (error) {
        console.error('Erreur lors de la suppression du dossier:', error);
        setError('Erreur lors de la suppression du dossier');
      }
    }
  }, [selectedCase]);

  const deleteCase = useCallback(async (id, title) => {
    if (await ask({ title: `Supprimer « ${title || 'Sans titre'} » ?`, text: 'Le cas, ses images et sa fiche seront effacés, sans retour possible.', confirm: 'Supprimer le cas', danger: true })) {
      setIsLoading(true);
      setError(null);
      try {
        await axios.delete(`/cases/${id}`);
        setCases(prevCases => prevCases.filter(c => c._id !== id));
        setSelectedCase(null);
      } catch (error) {
        console.error('Erreur lors de la suppression du cas:', error);
        setError('Erreur lors de la suppression du cas');
      } finally {
        setIsLoading(false);
      }
    }
  }, []);
  
  const deleteExistingImage = useCallback(async (caseId, folder, imagePath) => {
    try {
      const fileName = imagePath.split('/').pop();
      await axios.delete(`/cases/${caseId}/images`, {
        data: { folder, fileName }
      });
      const updatedCase = await axios.get(`/cases/${caseId}`);
      setCases(prevCases => prevCases.map(c => c._id === caseId ? updatedCase.data : c));
      setSelectedCase(updatedCase.data);
    } catch (error) {
      console.error('Erreur lors de la suppression de l\'image:', error);
      setError('Erreur lors de la suppression de l\'image');
    }
  }, []);
  
  const updateCaseDifficulty = useCallback(async (id, difficulty) => {
    try {
      await axios.patch(`/cases/${id}`, { difficulty });
      setCases(prevCases => prevCases.map(c => 
        c._id === id ? { ...c, difficulty } : c
      ));
    } catch (error) {
      console.error('Erreur lors de la mise à jour de la difficulté:', error);
    }
  }, []);
  
  const updateCaseAnswer = useCallback(async (id, answer) => {
    try {
      await axios.patch(`/cases/${id}`, { answer });
      setCases(prevCases => prevCases.map(c => 
        c._id === id ? { ...c, answer } : c
      ));
    } catch (error) {
      console.error('Erreur lors de la mise à jour de la réponse:', error);
    }
  }, []);

  const updateCaseClinicalInfo = useCallback(async (id, clinicalInfo) => {
    try {
      await axios.patch(`/cases/${id}`, { clinicalInfo });
      setCases(prevCases => prevCases.map(c => 
        c._id === id ? { ...c, clinicalInfo } : c
      ));
    } catch (error) {
      console.error('Erreur lors de la mise à jour des infos cliniques:', error);
    }
  }, []);
  
  const handleAddTag = useCallback(async (caseId, tag) => {
    try {
      const response = await axios.patch(`/cases/${caseId}/tags`, { tagToAdd: tag });
      setCases(prevCases => prevCases.map(c => c._id === caseId ? response.data : c));
    } catch (error) {
      console.error('Erreur lors de l\'ajout du tag:', error);
    }
  }, []);
  
  const handleRemoveTag = useCallback(async (caseId, tagToRemove) => {
    try {
      const response = await axios.patch(`/cases/${caseId}/tags`, { tagToRemove });
      setCases(prevCases => prevCases.map(c => c._id === caseId ? response.data : c));
    } catch (error) {
      console.error('Erreur lors de la suppression du tag:', error);
    }
  }, []);

  const handleTogglePublic = useCallback(async (id) => {
    try {
      const response = await axios.patch(`/cases/${id}/togglePublic`);
      if (response.data) {
        setCases(prevCases => 
          prevCases.map(c => 
            c._id === id ? { ...c, public: !c.public } : c
          )
        );
      }
    } catch (error) {
      console.error('Erreur lors du changement de visibilité du cas:', error);
    }
  }, []);

  
  const filteredCases = cases.filter((cas) => (
    normalize(cas.title).includes(normalize(searchTerm)) || normalize(caseName(cas)) === normalize(searchTerm).trim()
  ));
  const totalPages = Math.max(1, Math.ceil(filteredCases.length / itemsPerPage));
  const page = Math.min(currentPage, totalPages);
  const shownCases = filteredCases.slice((page - 1) * itemsPerPage, page * itemsPerPage);
  
  const handleReorderImages = useCallback(async (folder, reorderedImages) => {
  if (!selectedCase) return;
  
  try {
    // Mettre à jour l'état local immédiatement pour une meilleure UX
    setSelectedCase(prevCase => ({
      ...prevCase,
      images: {
        ...prevCase.images,
        [folder]: reorderedImages
      }
    }));

    // Mettre à jour les cas dans la liste
    setCases(prevCases => prevCases.map(c => 
      c._id === selectedCase._id 
        ? {
            ...c,
            images: {
              ...c.images,
              [folder]: reorderedImages
            }
          }
        : c
    ));

    // Appeler l'API avec la nouvelle route
    const response = await axios.patch(`/cases/${selectedCase._id}/reorder-images`, {
      folder,
      images: reorderedImages
    });

    if (!response.data) {
      throw new Error('Échec de la mise à jour');
    }

  } catch (error) {
    console.error('Erreur lors de la réorganisation des images:', error);
    // Recharger le cas en cas d'erreur
    await loadCase(selectedCase._id);
  }
}, [selectedCase, loadCase]);

  // Le cas choisi s'ouvre plus haut dans la page : on y remonte une fois chargé.
  const reopen = async (id) => {
    await loadCase(id);
    setTimeout(() => document.getElementById('cas-en-cours')?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  const pendingImages = Object.values(newImages).some((list) => list && list.length > 0);
  const [importing, setImporting] = useState(false);
  useUnsaved(pendingImages || importing, { title: 'Quitter cette page ?', text: 'Les images choisies ne sont pas encore toutes enregistrées.', confirm: 'Quitter', cancel: 'Rester ici' });

  return (
    <Page>
      <PageHead title="Importer et gérer les cas" lede="Un cas contient une ou plusieurs séries d'images, une réponse, et une fiche si tu le souhaites.">
        <Button onClick={() => setShowTutorial(true)}>Guide pas à pas, en images</Button>
      </PageHead>

      <CaseImporter selectedCase={selectedCase} onImported={handleImported} onBusy={setImporting} />

      <Section>
        <h2>Créer un cas vide ou en reprendre un</h2>
        <Pair>
        <InlineForm onSubmit={(e) => { e.preventDefault(); addNewCase(); }}>
          <label>
            Titre du nouveau cas
            <input type="text" value={newCaseTitle} onChange={(e) => setNewCaseTitle(e.target.value)} />
          </label>
          <PrimaryButton type="submit" disabled={!newCaseTitle.trim()}>Créer le cas</PrimaryButton>
        </InlineForm>
        <InlineForm as="div">
          <label>
            Cas en cours de modification
            <select value={selectedCase?._id || ''} onChange={(e) => (e.target.value ? loadCase(e.target.value) : setSelectedCase(null))}>
              <option value="">Aucun</option>
              {cases.map((cas) => <option key={cas._id} value={cas._id}>{caseName(cas)} : {cas.title}</option>)}
            </select>
          </label>
        </InlineForm>
        </Pair>
      </Section>

      {selectedCase && (
        <Section id="cas-en-cours">
          <h2>{caseName(selectedCase)} : {selectedCase.title}</h2>
          <Meta items={[
            plural(Object.values(selectedCase.images || {}).reduce((n, list) => n + list.length, 0), 'image'),
            plural(selectedCase.folders?.length || 0, 'série'),
            selectedCase.public ? 'Partagé' : 'Privé',
          ]} />
          <Actions style={{ margin: '0.75rem 0 1.25rem' }}>
            <FileLabel>
              {selectedCase.mainImage ? "Changer l'image de couverture" : "Choisir l'image de couverture"}
              <input type="file" accept="image/*" onChange={setMainImage} />
            </FileLabel>
          </Actions>

          {(selectedCase.folders || []).map((folder) => (
            <FolderBlock key={folder}>
              <h3>{folder}</h3>
              <Actions>
                <FileLabel className="quiet">
                  Ajouter des images
                  <input type="file" accept="image/*" multiple onChange={(e) => handleImageUpload(e, folder)} />
                </FileLabel>
                <FileLabel className="quiet">
                  {selectedCase.folderMainImages?.[folder] ? "Changer l'image de la série" : "Choisir l'image de la série"}
                  <input type="file" accept="image/*" onChange={(e) => setFolderMainImage(e, folder)} />
                </FileLabel>
                <DangerButton onClick={() => deleteFolder(folder)}>Supprimer la série</DangerButton>
              </Actions>
              {newImages[folder] && newImages[folder].length > 0 && (
                <Strip>
                  {newImages[folder].map((img, index) => (
                    <Thumb key={img.preview}>
                      <img src={img.preview} alt={`À ajouter, ${index + 1}`} />
                      <DangerButton onClick={() => removeImage(folder, index)}>Retirer</DangerButton>
                    </Thumb>
                  ))}
                </Strip>
              )}
              {selectedCase.images?.[folder]?.length > 0 && (
                <FolderGallery
                  folder={folder}
                  images={selectedCase.images[folder]}
                  onOpen={handleImageClick}
                  onDelete={(name, image) => deleteExistingImage(selectedCase._id, name, image)}
                  onReorder={handleReorderImages}
                />
              )}
            </FolderBlock>
          ))}

          <FolderBlock>
            <InlineForm onSubmit={(e) => { e.preventDefault(); addNewFolder(); }}>
              <label>
                Nouvelle série (T1, T2 sagittal, scanner coronal…)
                <input type="text" value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} />
              </label>
              <PrimaryButton type="submit" disabled={!newFolderName.trim()}>Ajouter la série</PrimaryButton>
            </InlineForm>
            {pendingImages && <PrimaryButton onClick={addImagesToCase}>Enregistrer les images choisies</PrimaryButton>}
          </FolderBlock>
        </Section>
      )}

      <Section>
        <h2 id="tous-les-cas" style={{ scrollMarginTop: 'calc(var(--sticky-top) + 12px)' }}>Tous tes cas</h2>
        <SearchField label="Rechercher un titre" value={searchTerm} onChange={(value) => { setSearchTerm(value); setCurrentPage(1); }} style={{ maxWidth: '26rem', marginBottom: '0.9rem' }} />
        {error && <Notice error>{error}</Notice>}
        {filteredCases.length === 0 ? (
          !isLoading && <Notice title="Aucun cas">{searchTerm ? 'Aucun titre ne correspond.' : 'Crée un cas ou importe une série pour commencer.'}</Notice>
        ) : (
          <>
            <Count>{filteredCases.length} cas</Count>
            <Rows>
              {shownCases.map((cas) => (
                <CaseRow key={cas._id}>
                  <Picture className="thumb" src={caseImage(cas)} loading="lazy" />
                  <div>
                    <RowTitle to={`/radiology-viewer/${cas._id}`}><span className="number">{caseName(cas)}</span>{cas.title || 'Sans titre'}</RowTitle>
                    <CaseMarks cas={cas} />
                    <div className="marks">
                      <DifficultyRating value={cas.difficulty || 1} onChange={(value) => updateCaseDifficulty(cas._id, value)} />
                      <TagEditor tags={cas.tags} onAdd={(tag) => handleAddTag(cas._id, tag)} onRemove={(tag) => handleRemoveTag(cas._id, tag)} />
                    </div>
                    <EditableText label="Réponse" value={cas.answer} onSave={(value) => updateCaseAnswer(cas._id, value)} />
                    <EditableText label="Contexte clinique" value={cas.clinicalInfo} onSave={(value) => updateCaseClinicalInfo(cas._id, value)} />
                    <Actions>
                      <Button onClick={() => reopen(cas._id)}>Modifier les images</Button>
                      <QuietLink to={`/sheet-editor/${cas._id}`}>{cas.sheet || cas.hasSheet ? 'Modifier la fiche' : 'Écrire la fiche'}</QuietLink>
                      <MoreMenu label={`Plus d'actions : ${cas.title || 'Sans titre'}`}>
                        <button type="button" onClick={() => handleTogglePublic(cas._id)}>{cas.public ? 'Ne plus partager' : 'Partager'}</button>
                        <button type="button" className="danger" onClick={() => deleteCase(cas._id, cas.title)}>Supprimer</button>
                      </MoreMenu>
                    </Actions>
                  </div>
                </CaseRow>
              ))}
            </Rows>
          </>
        )}
        <Pager page={page} total={totalPages} onChange={(next) => { setCurrentPage(next); document.getElementById('tous-les-cas')?.scrollIntoView(); }} />
      </Section>

      <Help>
        <h2>Tutoriel vidéo</h2>
        <iframe src="https://www.youtube.com/embed/NerjVRmP7TA" title="Importer un cas, en vidéo" loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen />
      </Help>

      {selectedImage && (
        <Lightbox role="dialog" aria-modal="true" aria-label="Image agrandie">
          <div>
            <button type="button" autoFocus onClick={closeImage}>Fermer</button>
            <button type="button" onClick={() => navigateImage(-1)}>Précédente</button>
            <button type="button" onClick={() => navigateImage(1)}>Suivante</button>
            <span>{currentFolder}, image {selectedImageIndex + 1} sur {selectedCase?.images?.[currentFolder]?.length}</span>
          </div>
          <img src={selectedImage} alt={`${currentFolder}, image ${selectedImageIndex + 1}`} />
        </Lightbox>
      )}

      {isLoading && <Busy><LoadingSpinner>Enregistrement ou chargement en cours…</LoadingSpinner></Busy>}

      {showTutorial && <TutorialOverlay steps={tutorialSteps} onClose={() => setShowTutorial(false)} />}
    </Page>
  );
}

export default CasesPage;
