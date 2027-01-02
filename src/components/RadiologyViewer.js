import React, { useState, useEffect, useCallback, useContext, useRef, memo, useMemo } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ThemeContext, ThemeProvider } from 'styled-components';
import { Box, Eye, FileText, ImageOff, MonitorUp, X } from 'lucide-react';
import axios from '../utils/axiosConfig';
import styles from './RadiologyViewer.module.css';
import ViewerSettings from './ViewerSettings';
import ViewerCursors, { endGesture, flashGesture, startGesture } from './ViewerCursors';
import MprViewer from './MprViewer';
import WindowedImage from './WindowedImage';
import WindowControls from './WindowControls';
import ErrorMessage from './ErrorMessage';
import LoadingSpinner from './LoadingSpinner';
import { say } from './shared/Dialogs';
import CaseNav, { viewerPath } from './CaseNav';
import AnswerPanel from './AnswerPanel';
import SliceMarks from './SliceMarks';
import ViewerTools, { ToolHint } from './ViewerTools';
import { accumulateSlices, readSensitivity, SENSITIVITY_STORAGE_KEY } from '../utils/viewerSensitivity';
import { createPreloader, toCdnUrl, toOriginUrl } from '../utils/imagePreloader';
import { readNativeSize, setNativeSize, SIZE_STORAGE_KEY } from '../utils/nativeSize';
import { createSliceStore, usesDensity } from '../utils/sliceStore';
import { isCtDensity } from '../utils/density';
import { adjustWindow } from '../utils/windowing';
import { guessAcquisition, MIN_SLICES } from '../utils/volume';
import { isShortcut, PLANE_KEYS } from '../utils/keyboard';
import { openInPacs } from '../utils/pacs';
import useDoubleClick from '../utils/useDoubleClick';
import useMarks from '../utils/useMarks';
import useStored from '../utils/useStored';
import useCaseSequence from '../utils/useCaseSequence';
import { themeFor } from '../theme';

const transformOf = ({ scale, translateX, translateY }) => `scale(${scale}) translate(${translateX}px, ${translateY}px)`;
const WHOLE_IMAGE = { scale: 1, translateX: 0, translateY: 0 };

// ==================== COMPOSANT PRINCIPAL ====================

function RadiologyViewer({ caseId, containerRef, viewMode, setViewMode }) {
  const navigate = useNavigate();
  const [currentCase, setCurrentCase] = useState(null);
  const [caseError, setCaseError] = useState('');
  const sequence = useCaseSequence(currentCase);
  const scrollRemainders = useRef({});
  const displayedImages = useRef({});
  const [sensitivity, setSensitivity] = useState(readSensitivity);

  useEffect(() => {
    scrollRemainders.current = {};
    try {
      localStorage.setItem(SENSITIVITY_STORAGE_KEY, JSON.stringify(sensitivity));
    } catch { /* Settings still work when storage is unavailable. */ }
  }, [sensitivity]);
  const [currentIndexLeft, setCurrentIndexLeft] = useState(0);
  const [currentIndexRight, setCurrentIndexRight] = useState(0);
  const [currentIndexTopLeft, setCurrentIndexTopLeft] = useState(0);
  const [currentIndexTopRight, setCurrentIndexTopRight] = useState(0);
  const [currentIndexBottomLeft, setCurrentIndexBottomLeft] = useState(0);
  const [currentIndexBottomRight, setCurrentIndexBottomRight] = useState(0);
  
  const [currentFolderLeft, setCurrentFolderLeft] = useState('');
  const [currentFolderRight, setCurrentFolderRight] = useState('');
  const [currentFolderTopLeft, setCurrentFolderTopLeft] = useState('');
  const [currentFolderTopRight, setCurrentFolderTopRight] = useState('');
  const [currentFolderBottomLeft, setCurrentFolderBottomLeft] = useState('');
  const [currentFolderBottomRight, setCurrentFolderBottomRight] = useState('');
  
  // 🚀 NOUVEAU : États de chargement
  const [loadingStates, setLoadingStates] = useState({
    left: false,
    right: false,
    single: false,
    topLeft: false,
    topRight: false,
    bottomLeft: false,
    bottomRight: false
  });
  
  // Détection mobile simple
  const [isMobile] = useState(() => {
    if (typeof window === 'undefined') return false;
    // A touchscreen laptop still needs mouse controls when its primary pointer is fine.
    return window.innerWidth <= 768 || window.matchMedia('(pointer: coarse)').matches;
  });
  
  const [brokenImages, setBrokenImages] = useState({}); // les vues dont l'image ne se charge pas
  const reportImage = useCallback((side, broken) => setBrokenImages(previous => (
    Boolean(previous[side]) === broken ? previous : { ...previous, [side]: broken }
  )), []);
  const [isResponseVisible, setIsResponseVisible] = useState(false);
  const [responseOpened, setResponseOpened] = useState(false); // une fois ouvert, le panneau garde ce qu'on y a écrit
  
  // 🆕 NOUVEAU : État pour les infos cliniques
  const [isClinicalInfoVisible, setIsClinicalInfoVisible] = useState(false);
  
  const [imageControls, setImageControls] = useState({
    left: { scale: 1, contrast: 100, brightness: 100, translateX: 0, translateY: 0 },
    right: { scale: 1, contrast: 100, brightness: 100, translateX: 0, translateY: 0 },
    single: { scale: 1, contrast: 100, brightness: 100, translateX: 0, translateY: 0 },
    topLeft: { scale: 1, contrast: 100, brightness: 100, translateX: 0, translateY: 0 },
    topRight: { scale: 1, contrast: 100, brightness: 100, translateX: 0, translateY: 0 },
    bottomLeft: { scale: 1, contrast: 100, brightness: 100, translateX: 0, translateY: 0 },
    bottomRight: { scale: 1, contrast: 100, brightness: 100, translateX: 0, translateY: 0 }
  });
  
  const [isPanning, setIsPanning] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isZooming, setIsZooming] = useState(false);
  const [isAdjustingContrast, setIsAdjustingContrast] = useState(false);
  const [startX, setStartX] = useState(0);
  const [startY, setStartY] = useState(0);
  const [isShortcutGuideVisible, setIsShortcutGuideVisible] = useState(false);

  // 📧 NOUVEAUX ÉTATS POUR DRAG & DROP MOBILE
  const [isDraggingFolder, setIsDraggingFolder] = useState(false);
  const [draggedFolder, setDraggedFolder] = useState(null);
  const [dragOverTarget, setDragOverTarget] = useState(null);

  // 🆕 NOUVEAUX ÉTATS POUR DOUBLE-TAP ET PAN MOBILE
  const [isDoubleTapPanning, setIsDoubleTapPanning] = useState(false);
  const [lastTapTime, setLastTapTime] = useState(0);
  const [panStartPoint, setPanStartPoint] = useState({ x: 0, y: 0 });
  const [currentPanOffset, setCurrentPanOffset] = useState({ x: 0, y: 0 });

  const leftViewerRef = useRef(null);
  const rightViewerRef = useRef(null);
  const singleViewerRef = useRef(null);
  const topLeftViewerRef = useRef(null);
  const topRightViewerRef = useRef(null);
  const bottomLeftViewerRef = useRef(null);
  const bottomRightViewerRef = useRef(null);

  const [touchStartPoints, setTouchStartPoints] = useState(null);
  const [initialScale, setInitialScale] = useState(1);
  const [lastTouch, setLastTouch] = useState({ x: 0, y: 0 });

  const [theme] = useState(document.documentElement.getAttribute('data-theme') || 'light');

  // 🔧 CORRECTION : Ajout d'une référence pour tracker le side actuel du drag
  const currentDragSideRef = useRef(null);

  // 🚀 NOUVEAU : Fonction pour obtenir l'URL d'une image
  const getImageUrl = useCallback((imagePath) => {
    if (!imagePath) return null;
    return toCdnUrl(imagePath.startsWith('http') ? imagePath : `${process.env.REACT_APP_SPACES_URL}/${imagePath}`);
  }, []);

  // La séquence ouverte se charge en entier, puis les autres en arrière-plan.
  // Sur téléphone, seulement les séquences ouvertes : un examen complet pèse des dizaines de Mo.
  const preloaderRef = useRef(null);
  useEffect(() => {
    if (!currentCase) return undefined;
    const preloader = createPreloader({
      folders: currentCase.folders || [],
      imagesOf: (folder) => (currentCase.images?.[folder] || []).map(getImageUrl),
      onlyOpened: isMobile || Boolean(navigator.connection?.saveData)
    });
    preloaderRef.current = preloader;
    return () => preloader.stop();
  }, [currentCase, getImageUrl, isMobile]);

  // Densités des coupes DICOM. Sur téléphone, on garde les JPG : elles pèsent quatre fois plus.
  const store = useMemo(() => createSliceStore(caseId), [caseId]);
  useEffect(() => () => store.clear(), [store]);
  const [failedDensities, setFailedDensities] = useState([]);
  const reportFailure = useCallback((folder) => setFailedDensities(previous => [...new Set([...previous, folder])]), []);
  const densityUrl = useCallback((folder, index) => {
    const url = currentCase?.images?.[folder]?.[index];
    return !isMobile && usesDensity(url) && !failedDensities.includes(folder) ? url : null;
  }, [currentCase, isMobile, failedDensities]);

  const [mprFolder, setMprFolder] = useState(null);
  const [mprPlane, setMprPlane] = useState(null); // plan à montrer en grand à l'ouverture ; sinon, les images d'origine
  const [mprLines, setMprLines] = useState(true);
  const toggleMprLines = useCallback(() => setMprLines(shown => !shown), []);
  const [mprLayouts, setMprLayouts] = useStored(`rifim.viewer.mpr.v2:${caseId}`); // plan et sens des séquences en JPG
  const openMpr = useCallback((folder, plane = null) => {
    if (!currentCase?.images?.[folder]?.length) return;
    setMprPlane(plane);
    setMprFolder(folder);
  }, [currentCase]);

  // ---- Double-clic : une vue seule en grand, puis retour à la disposition d'avant ----
  const [enlarged, setEnlarged] = useState(null); // { side, view } : la vue agrandie et le zoom qu'elle avait, rendu au retour
  const enlarge = useCallback((side) => {
    const { scale, translateX, translateY } = imageControls[side];
    setEnlarged({ side, view: { scale, translateX, translateY } });
    setImageControls(prev => ({ ...prev, [side]: { ...prev[side], ...WHOLE_IMAGE } }));
  }, [imageControls]);
  const shrink = useCallback(() => {
    if (!enlarged) return;
    const { side, view } = enlarged;
    setImageControls(prev => ({ ...prev, [side]: { ...prev[side], ...view } }));
    setEnlarged(null);
  }, [enlarged]);

  const mainFolder = enlarged ? {
    left: currentFolderLeft, right: currentFolderRight, topLeft: currentFolderTopLeft,
    topRight: currentFolderTopRight, bottomLeft: currentFolderBottomLeft, bottomRight: currentFolderBottomRight
  }[enlarged.side] : viewMode <= 2 ? currentFolderLeft : currentFolderTopLeft;

  const annotations = useMarks(caseId);
  const doubleClick = useDoubleClick(enlarged ? shrink : enlarge, Boolean(annotations.tool));
  const [negative, setNegative] = useState(false);

  // ==================== FONCTION loadImage SIMPLIFIÉE ==================== 
  
  const loadImage = useCallback((folder, index, side) => {
    if (!currentCase?.images?.[folder]) return;
    
    const imagePath = currentCase.images[folder][index];
    if (!imagePath) return;
    
    const imageUrl = getImageUrl(imagePath);
    
    let imageElement;
    switch(side) {
      case 'left':
        imageElement = leftViewerRef.current;
        break;
      case 'right':
        imageElement = rightViewerRef.current;
        break;
      case 'single':
        imageElement = singleViewerRef.current;
        break;
      case 'topLeft':
        imageElement = topLeftViewerRef.current;
        break;
      case 'topRight':
        imageElement = topRightViewerRef.current;
        break;
      case 'bottomLeft':
        imageElement = bottomLeftViewerRef.current;
        break;
      case 'bottomRight':
        imageElement = bottomRightViewerRef.current;
        break;
      default:
        imageElement = singleViewerRef.current;
    }
    
    if (imageElement) {
      displayedImages.current[side] = { folder, index };
      // Changer l'image directement
      imageElement.src = imageUrl;
      
      // Mettre à jour l'index
      switch(side) {
        case 'left':
        case 'single':
          setCurrentIndexLeft(index);
          break;
        case 'right':
          setCurrentIndexRight(index);
          break;
        case 'topLeft':
          setCurrentIndexTopLeft(index);
          break;
        case 'topRight':
          setCurrentIndexTopRight(index);
          break;
        case 'bottomLeft':
          setCurrentIndexBottomLeft(index);
          break;
        case 'bottomRight':
          setCurrentIndexBottomRight(index);
          break;
      }
      
      preloaderRef.current?.focus(folder, index, Object.values(displayedImages.current).map(shown => shown.folder));
    }
  }, [currentCase, getImageUrl]);

  // ==================== FONCTION handleScroll ==================== 
  
  const handleScroll = useCallback((deltaY, slowMode = false, side, keyboard = false) => {
    const threshold = slowMode ? 8 : 40;
    const positions = {
      single: [currentFolderLeft, currentIndexLeft],
      left: [currentFolderLeft, currentIndexLeft],
      right: [currentFolderRight, currentIndexRight],
      topLeft: [currentFolderTopLeft, currentIndexTopLeft],
      topRight: [currentFolderTopRight, currentIndexTopRight],
      bottomLeft: [currentFolderBottomLeft, currentIndexBottomLeft],
      bottomRight: [currentFolderBottomRight, currentIndexBottomRight]
    };
    const [folder, index] = positions[side] || positions.single;
    const images = currentCase?.images?.[folder];
    if (!images?.length) return;

    const previous = scrollRemainders.current[side];
    const { steps, remainder } = keyboard
      ? { steps: Math.sign(deltaY), remainder: 0 }
      : accumulateSlices(previous?.folder === folder ? previous.value : 0, deltaY, threshold, sensitivity.scroll);
    scrollRemainders.current[side] = { folder, value: remainder };

    // Use the last displayed slice even when multiple events arrive before React renders.
    const displayed = displayedImages.current[side];
    const currentIndex = displayed?.folder === folder ? displayed.index : index;
    const newIndex = Math.max(0, Math.min(images.length - 1, currentIndex + steps));
    if (newIndex !== currentIndex) loadImage(folder, newIndex, side);
    if ((newIndex === 0 && deltaY < 0) || (newIndex === images.length - 1 && deltaY > 0)) {
      scrollRemainders.current[side].value = 0;
    }
  }, [currentCase, currentFolderLeft, currentFolderRight, currentFolderTopLeft, currentFolderTopRight, 
      currentFolderBottomLeft, currentFolderBottomRight, currentIndexLeft, currentIndexRight, 
      currentIndexTopLeft, currentIndexTopRight, currentIndexBottomLeft, currentIndexBottomRight, loadImage, sensitivity.scroll]);

  // ==================== AUTRES FONCTIONS ====================

  const applyImageTransforms = useCallback((side) => {
    const controls = imageControls[side];
    
    let imageElement;
    switch(side) {
      case 'left':
        imageElement = leftViewerRef.current;
        break;
      case 'right':
        imageElement = rightViewerRef.current;
        break;
      case 'single':
        imageElement = singleViewerRef.current;
        break;
      case 'topLeft':
        imageElement = topLeftViewerRef.current;
        break;
      case 'topRight':
        imageElement = topRightViewerRef.current;
        break;
      case 'bottomLeft':
        imageElement = bottomLeftViewerRef.current;
        break;
      case 'bottomRight':
        imageElement = bottomRightViewerRef.current;
        break;
      default:
        imageElement = singleViewerRef.current;
    }
    
    if (imageElement && controls) {
      imageElement.style.transform = `scale(${controls.scale}) translate(${controls.translateX}px, ${controls.translateY}px)`;
      imageElement.style.filter = `contrast(${controls.contrast}%) brightness(${controls.brightness}%)${negative ? ' invert(1)' : ''}`;
    }
  }, [imageControls, negative]);

  const handleZoom = useCallback((side, deltaY) => {
    const zoomSensitivity = isMobile ? 0.002 : 0.001;
    const zoomFactor = Math.exp(deltaY * zoomSensitivity * sensitivity.zoom);
    
    setImageControls(prevControls => {
      const newControls = {
        ...prevControls,
        [side]: {
          ...prevControls[side],
          scale: Math.max(0.1, Math.min(5, prevControls[side].scale * zoomFactor))
        }
      };
      
      return newControls;
    });
  }, [isMobile, sensitivity.zoom]);

  const handlePan = useCallback((side, deltaX, deltaY) => {
    setImageControls(prevControls => {
      const newControls = {
        ...prevControls,
        [side]: {
          ...prevControls[side],
          translateX: prevControls[side].translateX + deltaX * sensitivity.pan,
          translateY: prevControls[side].translateY + deltaY * sensitivity.pan
        }
      };
      
      let imageElement;
      switch(side) {
        case 'left':
          imageElement = leftViewerRef.current;
          break;
        case 'right':
          imageElement = rightViewerRef.current;
          break;
        case 'single':
          imageElement = singleViewerRef.current;
          break;
        case 'topLeft':
          imageElement = topLeftViewerRef.current;
          break;
        case 'topRight':
          imageElement = topRightViewerRef.current;
          break;
        case 'bottomLeft':
          imageElement = bottomLeftViewerRef.current;
          break;
        case 'bottomRight':
          imageElement = bottomRightViewerRef.current;
          break;
        default:
          imageElement = singleViewerRef.current;
      }
      
      if (imageElement) {
        imageElement.style.transform = `scale(${newControls[side].scale}) translate(${newControls[side].translateX}px, ${newControls[side].translateY}px)`;
      }
      
      return newControls;
    });
  }, [sensitivity.pan]);

  const setWindow = useCallback((side, folder, window) => {
    setImageControls(prev => ({
      ...prev,
      [side]: { ...prev[side], contrast: 100, brightness: 100, window: window && { ...window, folder } }
    }));
  }, []);

  const handleContrast = useCallback((side, deltaX, deltaY = 0) => {
    const { folder, index } = displayedImages.current[side] || {};
    const url = densityUrl(folder, index);
    if (url) {
      // Vrai fenêtrage : on part de la fenêtre d'origine, connue dès que les densités de la coupe sont arrivées.
      setImageControls(prev => {
        const current = prev[side].window?.folder === folder ? prev[side].window : store.peek(url);
        if (!current) return prev;
        return { ...prev, [side]: {
          ...prev[side], contrast: 100, brightness: 100,
          window: { folder, ...adjustWindow(current, deltaX, deltaY, sensitivity.contrast) }
        } };
      });
      return;
    }

    const contrastSensitivity = 2 * sensitivity.contrast;
    const brightnessSensitivity = 2 * sensitivity.contrast;

    setImageControls(prevControls => {
      const newControls = {
        ...prevControls,
        [side]: {
          ...prevControls[side],
          contrast: Math.max(0, Math.min(300, prevControls[side].contrast + (deltaX * contrastSensitivity))),
          brightness: Math.max(0, Math.min(300, prevControls[side].brightness + (deltaY * brightnessSensitivity)))
        }
      };

      return newControls;
    });
  }, [sensitivity.contrast, densityUrl, store]);

  // ==================== GESTION TOUCH MOBILE ====================

  const handleTouchStart = useCallback((e, side) => {
    if (!isMobile) return;
    scrollRemainders.current[side] = undefined;
    
    const currentTime = Date.now();
    const tapInterval = currentTime - lastTapTime;
    
    // 🆕 DÉTECTION DU DOUBLE-TAP
    if (tapInterval < 300 && tapInterval > 0 && e.touches.length === 1) {
      // Double-tap détecté - active le mode pan
      e.preventDefault();
      e.stopPropagation();
      
      setIsDoubleTapPanning(true);
      setPanStartPoint({
        x: e.touches[0].clientX,
        y: e.touches[0].clientY
      });
      
      // Récupère les valeurs actuelles de translation
      const controls = imageControls[side];
      setCurrentPanOffset({
        x: controls.translateX,
        y: controls.translateY
      });
      
      // Feedback visuel (optionnel - bordure bleue temporaire)
      const viewerElement = e.currentTarget;
      viewerElement.style.borderColor = 'rgba(0, 102, 204, 0.5)';
      viewerElement.style.borderWidth = '3px';
      
      return;
    }
    
    setLastTapTime(currentTime);
    
    // Gestion normale du pinch-to-zoom (2 doigts)
    if (e.touches.length === 2) {
      e.preventDefault();
      e.stopPropagation();
      
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const distance = Math.hypot(
        touch2.clientX - touch1.clientX,
        touch2.clientY - touch1.clientY
      );
      setTouchStartPoints({
        distance,
        scale: imageControls[side].scale
      });
      setInitialScale(imageControls[side].scale);
    } else if (e.touches.length === 1 && !isDoubleTapPanning) {
      // Touch simple pour le scroll
      setLastTouch({
        x: e.touches[0].clientX,
        y: e.touches[0].clientY
      });
    }
  }, [isMobile, imageControls, lastTapTime, isDoubleTapPanning]);
  
  const handleTouchMove = useCallback((e, side) => {
    if (!isMobile) return;
    
    // 🆕 GESTION DU PAN APRÈS DOUBLE-TAP
    if (isDoubleTapPanning && e.touches.length === 1) {
      e.preventDefault();
      e.stopPropagation();
      
      const touch = e.touches[0];
      const deltaX = touch.clientX - panStartPoint.x;
      const deltaY = touch.clientY - panStartPoint.y;
      
      // Applique le déplacement avec une sensibilité ajustée
      const panSensitivity = 0.5 * sensitivity.pan;
      
      setImageControls(prev => ({
        ...prev,
        [side]: {
          ...prev[side],
          translateX: currentPanOffset.x + (deltaX * panSensitivity),
          translateY: currentPanOffset.y + (deltaY * panSensitivity)
        }
      }));
      
      // Applique immédiatement la transformation
      let imageElement;
      switch(side) {
        case 'left':
          imageElement = leftViewerRef.current;
          break;
        case 'right':
          imageElement = rightViewerRef.current;
          break;
        case 'single':
          imageElement = singleViewerRef.current;
          break;
        case 'topLeft':
          imageElement = topLeftViewerRef.current;
          break;
        case 'topRight':
          imageElement = topRightViewerRef.current;
          break;
        case 'bottomLeft':
          imageElement = bottomLeftViewerRef.current;
          break;
        case 'bottomRight':
          imageElement = bottomRightViewerRef.current;
          break;
        default:
          imageElement = singleViewerRef.current;
      }
      
      if (imageElement) {
        const controls = imageControls[side];
        imageElement.style.transform = `scale(${controls.scale}) translate(${currentPanOffset.x + (deltaX * panSensitivity)}px, ${currentPanOffset.y + (deltaY * panSensitivity)}px)`;
      }
      
      return;
    }
    
    // Gestion du pinch-to-zoom (2 doigts)
    if (e.touches.length === 2) {
      e.preventDefault();
      e.stopPropagation();
      
      if (touchStartPoints) {
        const touch1 = e.touches[0];
        const touch2 = e.touches[1];
        const newDistance = Math.hypot(
          touch2.clientX - touch1.clientX,
          touch2.clientY - touch1.clientY
        );
    
        const scaleFactor = Math.pow(newDistance / Math.max(1, touchStartPoints.distance), sensitivity.zoom);
        const newScale = Math.max(0.1, Math.min(5, initialScale * scaleFactor));
    
        setImageControls(prev => ({
          ...prev,
          [side]: {
            ...prev[side],
            scale: newScale
          }
        }));
        
        let imageElement;
        switch(side) {
          case 'left':
            imageElement = leftViewerRef.current;
            break;
          case 'right':
            imageElement = rightViewerRef.current;
            break;
          case 'single':
            imageElement = singleViewerRef.current;
            break;
          default:
            imageElement = singleViewerRef.current;
        }
        
        if (imageElement) {
          const controls = imageControls[side];
          imageElement.style.transform = `scale(${newScale}) translate(${controls.translateX}px, ${controls.translateY}px)`;
        }
      }
    } else if (e.touches.length === 1 && !isDoubleTapPanning) {
      // Scroll normal (sans double-tap)
      const touch = e.touches[0];
      const deltaY = touch.clientY - lastTouch.y;
      
      handleScroll(deltaY * 5, false, side);
      
      setLastTouch({
        x: touch.clientX,
        y: touch.clientY
      });
    }
  }, [isMobile, isDoubleTapPanning, panStartPoint, currentPanOffset, touchStartPoints, 
      initialScale, handleScroll, lastTouch, imageControls, sensitivity.pan, sensitivity.zoom]);
  
  const handleTouchEnd = useCallback((e, side) => {
    if (!isMobile) return;
    
    // 🆕 FIN DU PAN APRÈS DOUBLE-TAP
    if (isDoubleTapPanning) {
      e.preventDefault();
      e.stopPropagation();
      
      setIsDoubleTapPanning(false);
      
      // Retire le feedback visuel
      const viewerElement = e.currentTarget;
      viewerElement.style.borderColor = '';
      viewerElement.style.borderWidth = '';
      
      // Sauvegarde la position finale
      const controls = imageControls[side];
      setCurrentPanOffset({
        x: controls.translateX,
        y: controls.translateY
      });
    }
    
    if (e.changedTouches.length === 2 || touchStartPoints) {
      e.preventDefault();
      e.stopPropagation();
    }
    
    setTouchStartPoints(null);
  }, [isMobile, touchStartPoints, isDoubleTapPanning, imageControls]);

  // ==================== FONCTION DE CHANGEMENT DE MODE ====================

  const cycleViewMode = useCallback(() => {
    if (enlarged) {
      shrink(); // le bouton porte encore le nom de la disposition d'avant : il y ramène
      return;
    }
    if (isMobile) {
      setViewMode(viewMode === 1 ? 2 : 1);
      return;
    }
    const nextMode = viewMode >= 4 ? 1 : viewMode + 1;
    if (nextMode === 1 && singleViewerRef.current && leftViewerRef.current) {
      singleViewerRef.current.src = leftViewerRef.current.src;
      setImageControls(prevControls => ({ ...prevControls, single: { ...prevControls.left } }));
    } else if (nextMode === 2 && leftViewerRef.current && singleViewerRef.current) {
      leftViewerRef.current.src = singleViewerRef.current.src;
      rightViewerRef.current.src = singleViewerRef.current.src;
      setImageControls(prevControls => ({ ...prevControls, left: { ...prevControls.single }, right: { ...prevControls.single } }));
    }
    setViewMode(nextMode);
  }, [isMobile, viewMode, setViewMode, enlarged, shrink]);

  // 🆕 FONCTION DE RESET DE POSITION (triple-tap optionnel)
  const resetImagePosition = useCallback((side) => {
    setImageControls(prev => ({
      ...prev,
      [side]: {
        ...prev[side],
        translateX: 0,
        translateY: 0,
        scale: 1
      }
    }));
  }, []);

  const resetContrast = useCallback((side) => {
    setImageControls(prev => ({
      ...prev,
      [side]: { ...prev[side], contrast: 100, brightness: 100, window: null }
    }));
  }, []);

  const [nativeSize, setNativeSizeMode] = useState(readNativeSize);
  const [mprNativeSize, setMprNativeSize] = useState(false); // dans le MPR, chaque image remplit d'abord sa case

  // Changer de taille repart d'une image centrée et sans zoom, sinon « taille réelle » ne le serait pas.
  const toggleNativeSize = useCallback(() => {
    if (mprFolder) {
      setMprNativeSize(native => !native);
      return;
    }
    const next = !nativeSize;
    setNativeSizeMode(next);
    try {
      localStorage.setItem(SIZE_STORAGE_KEY, next ? 'native' : 'fit');
    } catch { /* Le choix reste valable jusqu'à la fermeture de la page. */ }
    setImageControls(prev => Object.fromEntries(Object.entries(prev).map(([side, controls]) => [
      side, { ...controls, ...WHOLE_IMAGE }
    ])));
    setEnlarged(view => view && { ...view, view: WHOLE_IMAGE });
  }, [nativeSize, mprFolder]);

  // Le zoom du navigateur ou un changement d'écran modifie la taille d'un pixel.
  useEffect(() => {
    const update = () => containerRef.current?.querySelectorAll('[data-viewer-side] img, [data-viewer-side] canvas').forEach(setNativeSize);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // ==================== 📧 NOUVEAU SYSTÈME DRAG & DROP MOBILE ====================

  // Fonction de gestion du début de drag (mobile uniquement pour dossiers)
  const handleMobileDragStart = useCallback((event, folder) => {
    if (!isMobile) return;
    
    event.preventDefault();
    setIsDraggingFolder(true);
    setDraggedFolder(folder);
    
    // Feedback visuel
    event.currentTarget.style.opacity = '0.7';
    event.currentTarget.style.transform = 'scale(0.95)';
  }, [isMobile]);

  // Fonction de gestion du drag move (mobile)
  const handleMobileDragMove = useCallback((event) => {
    if (!isMobile || !isDraggingFolder) return;
    
    event.preventDefault();
    
    // Obtenir l'élément sous le doigt
    const touch = event.touches[0];
    const elementBelow = document.elementFromPoint(touch.clientX, touch.clientY);
    
    // Vérifier si on est au-dessus d'un viewer
    const viewer = elementBelow?.closest('[data-viewer-side]');
    if (viewer) {
      const side = viewer.getAttribute('data-viewer-side');
      setDragOverTarget(side);
      viewer.style.borderColor = '#0066CC';
      viewer.style.backgroundColor = 'rgba(0, 102, 204, 0.1)';
    } else {
      setDragOverTarget(null);
      // Nettoyer les styles des viewers
      document.querySelectorAll('[data-viewer-side]').forEach(v => {
        v.style.borderColor = '';
        v.style.backgroundColor = '';
      });
    }
  }, [isMobile, isDraggingFolder]);

  // Fonction de gestion de la fin du drag (mobile)
  const handleMobileDragEnd = useCallback((event) => {
    if (!isMobile) return;
    
    event.preventDefault();
    
    // Restaurer l'apparence du thumbnail
    event.currentTarget.style.opacity = '';
    event.currentTarget.style.transform = '';
    
    // Si on a un target valide, charger l'image
    if (dragOverTarget && draggedFolder && currentCase?.images?.[draggedFolder]) {
      loadImage(draggedFolder, 0, dragOverTarget);
      
      // Mettre à jour le dossier et l'index selon le côté
      switch(dragOverTarget) {
        case 'left':
        case 'single':
          setCurrentFolderLeft(draggedFolder);
          setCurrentIndexLeft(0);
          break;
        case 'right':
          setCurrentFolderRight(draggedFolder);
          setCurrentIndexRight(0);
          break;
        case 'topLeft':
          setCurrentFolderTopLeft(draggedFolder);
          setCurrentIndexTopLeft(0);
          break;
        case 'topRight':
          setCurrentFolderTopRight(draggedFolder);
          setCurrentIndexTopRight(0);
          break;
        case 'bottomLeft':
          setCurrentFolderBottomLeft(draggedFolder);
          setCurrentIndexBottomLeft(0);
          break;
        case 'bottomRight':
          setCurrentFolderBottomRight(draggedFolder);
          setCurrentIndexBottomRight(0);
          break;
      }
    }
    
    // Nettoyer les styles des viewers
    document.querySelectorAll('[data-viewer-side]').forEach(v => {
      v.style.borderColor = '';
      v.style.backgroundColor = '';
    });
    
    // Reset des états
    setIsDraggingFolder(false);
    setDraggedFolder(null);
    setDragOverTarget(null);
  }, [isMobile, dragOverTarget, draggedFolder, currentCase, loadImage]);

  // ==================== GESTION DRAG & DROP (DESKTOP) ====================

  const handleDragStart = useCallback((event, folder) => {
    if (isMobile) {
      event.preventDefault();
      return;
    }
    
    event.dataTransfer.setData('text/plain', folder);
    event.target.classList.add('dragging');
  }, [isMobile]);

  // Affiche une séquence dans une vue, à partir de sa première coupe.
  const showFolder = useCallback((folder, side) => {
    if (!currentCase?.images?.[folder]) return;
    loadImage(folder, 0, side);
    const [setFolder, setIndex] = {
      left: [setCurrentFolderLeft, setCurrentIndexLeft],
      single: [setCurrentFolderLeft, setCurrentIndexLeft],
      right: [setCurrentFolderRight, setCurrentIndexRight],
      topLeft: [setCurrentFolderTopLeft, setCurrentIndexTopLeft],
      topRight: [setCurrentFolderTopRight, setCurrentIndexTopRight],
      bottomLeft: [setCurrentFolderBottomLeft, setCurrentIndexBottomLeft],
      bottomRight: [setCurrentFolderBottomRight, setCurrentIndexBottomRight]
    }[side];
    setFolder(folder);
    setIndex(0);
  }, [currentCase, loadImage]);

  const handleDrop = useCallback((event, side) => {
    event.preventDefault();
    if (isMobile) return;
    showFolder(event.dataTransfer.getData('text'), side);
    event.target.classList.remove('drag-over');
    document.querySelectorAll('.folder-thumbnail').forEach(el => el.classList.remove('dragging'));
  }, [showFolder, isMobile]);

  // ==================== GESTION SOURIS (DESKTOP SEULEMENT) ====================

  const handleMouseDown = useCallback((e, side) => {
    if (isMobile) return;
    scrollRemainders.current[side] = undefined;
    
    // 🔧 CORRECTION : Stocker le side actuel
    currentDragSideRef.current = side;
    
    if (e.button === 0 && e.shiftKey) {
      setIsPanning(true);
    } else if (e.button === 2 && e.shiftKey) {
      setIsAdjustingContrast(true);
      const { folder, index } = displayedImages.current[side] || {};
      const url = densityUrl(folder, index);
      if (url) store.load(folder, url).catch(() => reportFailure(folder));
    } else if (e.button === 2) {
      setIsZooming(true);
    } else if (e.button === 0) {
      setIsDragging(true);
    }
    setStartX(e.clientX);
    setStartY(e.clientY);
    e.preventDefault();
  }, [isMobile, densityUrl, store, reportFailure]);

  const handleMouseUp = useCallback(() => {
    if (isMobile) return;
    setIsDragging(false);
    setIsPanning(false);
    setIsZooming(false);
    setIsAdjustingContrast(false);
    // 🔧 CORRECTION : Reset le side stocké
    currentDragSideRef.current = null;
  }, [isMobile]);

  const handleMouseMove = useCallback((e, side) => {
    if (isMobile) return;
    
    // 🔧 CORRECTION : Ne traiter que si on est vraiment en train de faire une action
    if (!isPanning && !isZooming && !isAdjustingContrast && !isDragging) {
      return; // Ne rien faire si aucune action n'est en cours
    }
    // Un clic relâché hors de la page n'est pas toujours signalé : sans bouton enfoncé, le geste est fini.
    if (!e.buttons) {
      handleMouseUp();
      return;
    }
    
    // 🔧 CORRECTION : Utiliser le side stocké au mousedown
    const activeSide = currentDragSideRef.current || side;
    
    const deltaX = e.clientX - startX;
    const deltaY = e.clientY - startY;

    if (isPanning) {
      handlePan(activeSide, deltaX, deltaY);
    } else if (isZooming) {
      handleZoom(activeSide, -deltaY);
    } else if (isAdjustingContrast) {
      handleContrast(activeSide, deltaX, -deltaY);
    } else if (isDragging) {
      handleScroll(deltaY, true, activeSide);
    }

    setStartX(e.clientX);
    setStartY(e.clientY);
  }, [isPanning, isZooming, isAdjustingContrast, isDragging, startX, startY, handlePan, handleZoom, handleContrast, handleScroll, handleMouseUp, isMobile]);

  // Le curseur montre le geste en cours.
  useEffect(() => {
    const gesture = isPanning ? 'pan' : isZooming ? 'zoom' : isAdjustingContrast ? 'window' : isDragging ? 'scroll' : null;
    if (!gesture) return undefined;
    startGesture(gesture);
    return endGesture;
  }, [isPanning, isZooming, isAdjustingContrast, isDragging]);

  // 🔧 CORRECTION : Ajouter un handler global pour mouseup
  useEffect(() => {
    if (isMobile) return;
    
    const handleGlobalMouseUp = () => {
      setIsDragging(false);
      setIsPanning(false);
      setIsZooming(false);
      setIsAdjustingContrast(false);
      currentDragSideRef.current = null;
    };

    const handleGlobalMouseLeave = (e) => {
      // Ne reset que si on quitte vraiment la fenêtre
      if (!e.relatedTarget || e.relatedTarget.nodeName === 'HTML') {
        handleGlobalMouseUp();
      }
    };

    document.addEventListener('mouseup', handleGlobalMouseUp);
    document.addEventListener('mouseleave', handleGlobalMouseLeave);

    return () => {
      document.removeEventListener('mouseup', handleGlobalMouseUp);
      document.removeEventListener('mouseleave', handleGlobalMouseLeave);
    };
  }, [isMobile]);

  // ==================== GESTION WHEEL (DESKTOP SEULEMENT) ==================== 
  
  const handleWheelEvent = useCallback((e) => {
    if (isMobile) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    // La vue survolée est lue sur l'attribut data-viewer-side, présent dans tous les modes.
    const targetSide = e.target.closest('[data-viewer-side]')?.dataset.viewerSide
      || (viewMode === 1 ? 'single' : viewMode === 2 ? 'left' : null);
    if (!targetSide) return;
    
    if (e.ctrlKey || e.metaKey) {
      handleZoom(targetSide, -e.deltaY);
      flashGesture('zoom');
    } else {
      // Wheel events can be expressed in pixels, lines or pages.
      const delta = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1);
      handleScroll(delta, false, targetSide);
      flashGesture('scroll');
    }
  }, [viewMode, handleZoom, handleScroll, isMobile]);

  // ==================== EFFECTS ==================== 

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // 📧 CORRECTION : Force le no-scroll sur mobile avec classe CSS
  useEffect(() => {
    // Ajoute la classe pour identifier la page RadiologyViewer
    document.body.classList.add('radiology-viewer-page');
    
    // Cleanup au démontage : supprime la classe
    return () => {
      document.body.classList.remove('radiology-viewer-page');
    };
  }, []);

  // Force les bonnes dimensions sur mobile
  useEffect(() => {
    if (isMobile && viewMode > 2) {
      setViewMode(1);
    }
  }, [isMobile, viewMode, setViewMode]);

  // Effect pour gérer la molette (desktop uniquement)
  useEffect(() => {
    if (isMobile) return;
    
    const mainViewer = document.getElementById('main-viewer');
    if (mainViewer) {
      mainViewer.addEventListener('wheel', handleWheelEvent, { passive: false });
    }

    return () => {
      if (mainViewer) {
        mainViewer.removeEventListener('wheel', handleWheelEvent);
      }
    };
  }, [handleWheelEvent, isMobile, currentCase]);

  // Touches clavier (desktop uniquement)
  useEffect(() => {
    if (isMobile) return;
    
    const showMode = (mode) => {
      setMprFolder(null);
      shrink();
      setViewMode(mode);
    };
    const handleKeyDown = (event) => {
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (mprFolder) return; // le MPR a son propre défilement
        event.preventDefault();
        const sides = enlarged ? [enlarged.side] : viewMode === 1 ? ['single'] : viewMode === 2 ? ['left', 'right']
          : viewMode === 3 ? ['topLeft', 'topRight', 'bottomLeft']
          : ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'];
        sides.forEach(side => handleScroll(event.key === 'ArrowDown' ? 1 : -1, false, side, true));
        return;
      }
      if (!isShortcut(event)) return;
      const letter = event.key?.toLowerCase();
      if (letter === 'v') {
        setMprFolder(null);
        return;
      }
      if (letter === 'n' || letter === 'p') {
        const target = letter === 'n' ? sequence.next : sequence.previous;
        if (target) navigate(viewerPath(target), { replace: true });
        return;
      }
      if (!mprFolder && (letter === 'm' || PLANE_KEYS[letter])) {
        openMpr(mainFolder, PLANE_KEYS[letter]); // une fois ouvert, le MPR gère lui-même A, C et S
        return;
      }
      if (event.key === "&" || event.key === "1") {
        showMode(1);
      } else if (event.key === "é" || event.key === "2") {
        showMode(2);
      } else if (event.key === "\"" || event.key === "3") {
        showMode(3);
      } else if (event.key === "'" || event.key === "4") {
        showMode(4);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleScroll, viewMode, setViewMode, isMobile, mprFolder, mainFolder, openMpr, enlarged, shrink, sequence.next, sequence.previous, navigate]);

  // Effect pour charger le cas
  useEffect(() => {
    const fetchCase = async () => {
      try {
        setCaseError('');
        const response = await axios.get(`/cases/${caseId}`);
        const caseData = response.data;
        setCurrentCase(caseData);
        
        if (caseData.folders && caseData.folders.length > 0) {
          const folders = caseData.folders;
          setCurrentFolderLeft(folders[0] || '');
          setCurrentFolderRight(folders[1] || folders[0] || '');
          setCurrentFolderTopLeft(folders[0] || '');
          setCurrentFolderTopRight(folders[1] || folders[0] || '');
          setCurrentFolderBottomLeft(folders[2] || folders[0] || '');
          setCurrentFolderBottomRight(folders[3] || folders[1] || folders[0] || '');
          
          setCurrentIndexLeft(0);
          setCurrentIndexRight(0);
          setCurrentIndexTopLeft(0);
          setCurrentIndexTopRight(0);
          setCurrentIndexBottomLeft(0);
          setCurrentIndexBottomRight(0);
        }
      } catch (error) {
        console.error('Erreur lors de la récupération du cas:', error);
        setCaseError([403, 404].includes(error.response?.status)
          ? "Ce cas n'existe pas, ou il est privé."
          : 'Impossible de charger ce cas. Recharge la page pour réessayer.');
      }
    };

    fetchCase();
  }, [caseId]);

  // Effects pour charger les images initiales
  useEffect(() => {
    if (currentCase && currentFolderLeft && (viewMode === 1 ? singleViewerRef.current : leftViewerRef.current)) {
      loadImage(currentFolderLeft, currentIndexLeft, viewMode === 1 ? 'single' : 'left');
    }
  }, [currentCase, currentFolderLeft, currentIndexLeft, viewMode, loadImage]);
  
  useEffect(() => {
    if (currentCase && currentFolderRight && rightViewerRef.current && viewMode >= 2) {
      loadImage(currentFolderRight, currentIndexRight, 'right');
    }
  }, [currentCase, currentFolderRight, currentIndexRight, viewMode, loadImage]);

  useEffect(() => {
    if (currentCase && currentFolderTopLeft && topLeftViewerRef.current && (viewMode === 3 || viewMode === 4)) {
      loadImage(currentFolderTopLeft, currentIndexTopLeft, 'topLeft');
    }
  }, [currentCase, currentFolderTopLeft, currentIndexTopLeft, viewMode, loadImage]);

  useEffect(() => {
    if (currentCase && currentFolderTopRight && topRightViewerRef.current && (viewMode === 3 || viewMode === 4)) {
      loadImage(currentFolderTopRight, currentIndexTopRight, 'topRight');
    }
  }, [currentCase, currentFolderTopRight, currentIndexTopRight, viewMode, loadImage]);

  useEffect(() => {
    if (currentCase && currentFolderBottomLeft && bottomLeftViewerRef.current && (viewMode === 3 || viewMode === 4)) {
      loadImage(currentFolderBottomLeft, currentIndexBottomLeft, 'bottomLeft');
    }
  }, [currentCase, currentFolderBottomLeft, currentIndexBottomLeft, viewMode, loadImage]);

  useEffect(() => {
    if (currentCase && currentFolderBottomRight && bottomRightViewerRef.current && viewMode === 4) {
      loadImage(currentFolderBottomRight, currentIndexBottomRight, 'bottomRight');
    }
  }, [currentCase, currentFolderBottomRight, currentIndexBottomRight, viewMode, loadImage]);

  // Effect pour les transformations d'images
  useEffect(() => {
    applyImageTransforms('left');
    applyImageTransforms('right');
    applyImageTransforms('single');
    applyImageTransforms('topLeft');
    applyImageTransforms('topRight');
    applyImageTransforms('bottomLeft');
    applyImageTransforms('bottomRight');
    // viewMode : changer de mode recrée les <img>, il faut leur réappliquer les réglages.
  }, [imageControls, applyImageTransforms, viewMode]);

  // ==================== FONCTIONS HELPER ====================

  const getFolderName = useCallback((side) => {
    switch(side) {
      case 'left':
      case 'single':
        return currentFolderLeft;
      case 'right':
        return currentFolderRight;
      case 'topLeft':
        return currentFolderTopLeft;
      case 'topRight':
        return currentFolderTopRight;
      case 'bottomLeft':
        return currentFolderBottomLeft;
      case 'bottomRight':
        return currentFolderBottomRight;
      default:
        return '';
    }
  }, [currentFolderLeft, currentFolderRight, currentFolderTopLeft, currentFolderTopRight, 
      currentFolderBottomLeft, currentFolderBottomRight]);

  const getCurrentIndex = useCallback((side) => {
    switch(side) {
      case 'left':
      case 'single':
        return currentIndexLeft;
      case 'right':
        return currentIndexRight;
      case 'topLeft':
        return currentIndexTopLeft;
      case 'topRight':
        return currentIndexTopRight;
      case 'bottomLeft':
        return currentIndexBottomLeft;
      case 'bottomRight':
        return currentIndexBottomRight;
      default:
        return 0;
    }
  }, [currentIndexLeft, currentIndexRight, currentIndexTopLeft, currentIndexTopRight, 
      currentIndexBottomLeft, currentIndexBottomRight]);

  // ==================== FONCTION DE RENDU DES VIEWERS ====================

  const renderViewer = useCallback((side, className = '') => {
    const folderName = getFolderName(side);
    const currentIndex = getCurrentIndex(side);
    const totalImages = currentCase?.images?.[folderName]?.length || 0;
    const isLoading = loadingStates[side];
    const controls = imageControls[side];
    const density = densityUrl(folderName, currentIndex);
    // Une fenêtre réglée sur une séquence n'a pas de sens sur une autre.
    const window = density && controls.window?.folder === folderName ? controls.window : null;
    
    let viewerRef;
    switch(side) {
      case 'left':
        viewerRef = leftViewerRef;
        break;
      case 'right':
        viewerRef = rightViewerRef;
        break;
      case 'single':
        viewerRef = singleViewerRef;
        break;
      case 'topLeft':
        viewerRef = topLeftViewerRef;
        break;
      case 'topRight':
        viewerRef = topRightViewerRef;
        break;
      case 'bottomLeft':
        viewerRef = bottomLeftViewerRef;
        break;
      case 'bottomRight':
        viewerRef = bottomRightViewerRef;
        break;
      default:
        viewerRef = singleViewerRef;
    }

    return (
      <div 
        className={`${styles.viewer} ${className} ${styles[side]} ${isLoading ? styles.loading : ''} ${enlarged ? (enlarged.side === side ? styles.enlarged : styles.behind) : ''}`}
        data-viewer-side={side}
        {...(!isMobile && side !== 'single' ? doubleClick(side) : {})}
        onMouseDown={(e) => handleMouseDown(e, side)}
        onMouseMove={(e) => handleMouseMove(e, side)}
        onMouseUp={handleMouseUp}
        onContextMenu={(e) => e.preventDefault()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => handleDrop(e, side)}
        onTouchStart={(e) => handleTouchStart(e, side)}
        onTouchMove={(e) => handleTouchMove(e, side)}
        onTouchEnd={(e) => handleTouchEnd(e, side)}
      >
        <div className={styles.folderLabel}>
          {folderName} - {currentIndex + 1}/{totalImages}
        </div>
        <img 
          ref={viewerRef}
          className={`${styles.image} ${brokenImages[side] ? styles.imageBroken : ''}`}
          alt={totalImages ? `${folderName}, image ${currentIndex + 1} sur ${totalImages}` : ''}
          onLoad={(e) => { setNativeSize(e.currentTarget); reportImage(side, false); }}
          onError={(e) => {
            // Si le CDN ne répond pas, l'image reste disponible à son adresse d'origine.
            const originUrl = toOriginUrl(e.currentTarget.src);
            if (originUrl !== e.currentTarget.src) e.currentTarget.src = originUrl;
            else reportImage(side, true);
          }}
        />
        {(brokenImages[side] || totalImages === 0) && (
          <div className={styles.imageMessage} role="status">
            <ImageOff size={26} aria-hidden="true" />
            <p>{totalImages === 0 ? "Ce cas n'a pas d'image dans cette série." : `L'image ${currentIndex + 1} ne s'affiche pas. Vérifie ta connexion.`}</p>
            {totalImages > 0 && <button type="button" className={styles.contrastReset} onClick={() => loadImage(folderName, currentIndex, side)}>Réessayer</button>}
          </div>
        )}
        {window && (
          <WindowedImage store={store} folder={folderName} urls={currentCase.images[folderName]} index={currentIndex}
            window={window} transform={transformOf(controls)} filter={negative ? 'invert(1)' : undefined} onError={reportFailure} />
        )}
        {!isMobile && totalImages > 0 && (
          <SliceMarks store={store} folder={folderName} url={currentCase.images[folderName][currentIndex]} index={currentIndex}
            isDensity={Boolean(density)} elementRef={viewerRef} controls={controls} annotations={annotations} />
        )}
        <WindowControls window={window} contrast={Math.round(controls.contrast)} brightness={Math.round(controls.brightness)}
          onWindow={isCtDensity(density) ? (next) => setWindow(side, folderName, next) : undefined}
          onReset={() => resetContrast(side)} />
      </div>
    );
  }, [handleMouseDown, doubleClick, enlarged, handleMouseMove, handleMouseUp, handleDrop, 
      handleTouchStart, handleTouchMove, handleTouchEnd, getFolderName, getCurrentIndex, 
      currentCase, loadingStates, imageControls, brokenImages, reportImage, loadImage, resetContrast, densityUrl, store, setWindow, reportFailure, negative, isMobile, annotations]);

  // 🚀 NOUVEAU : Fonction de rendu optimisée pour les thumbnails
  const renderFolderThumbnails = useCallback(() => {
    if (!currentCase || !currentCase.folders) return null;

    return (
      <div id="folder-thumbnails" className={styles.folderGrid}>
        {currentCase.folders.map(folder => {          
          return (
            <div
              key={folder}
              className={styles.folderThumbnail}
              draggable={!isMobile}
              onDragStart={(e) => {
                if (!isMobile) {
                  handleDragStart(e, folder);
                }
              }}
              onClick={(e) => {
                if (!isMobile) {
                  showFolder(folder, enlarged?.side || (viewMode === 1 ? 'single' : 'left'));
                  setMprFolder(open => open && folder);
                }
              }}
              onTouchStart={(e) => {
                if (isMobile) {
                  // Stocke le temps et la position du touch start
                  e.currentTarget.touchStartTime = Date.now();
                  e.currentTarget.touchStartY = e.touches[0].clientY;
                }
              }}
              onTouchEnd={(e) => {
                if (isMobile) {
                  const touchDuration = Date.now() - (e.currentTarget.touchStartTime || 0);
                  const touchStartY = e.currentTarget.touchStartY || 0;
                  const currentY = e.changedTouches[0].clientY;
                  const touchMoved = Math.abs(currentY - touchStartY);

                  // Si c'est un tap rapide (< 200ms) et sans mouvement (< 10px), c'est un click
                  if (touchDuration < 200 && touchMoved < 10) {
                    e.preventDefault();
                    loadImage(folder, 0, viewMode === 1 ? 'single' : 'left');
                    setCurrentFolderLeft(folder);
                    setCurrentIndexLeft(0);
                  }
                }
              }}
            >
              {/* Sans vignette, ou si elle ne se charge pas, il reste le nom de la série sur fond noir. */}
              {(currentCase.folderMainImages?.[folder] || currentCase.images?.[folder]?.[0]) && (
                <img
                  src={currentCase.folderMainImages?.[folder] || currentCase.images[folder][0]}
                  alt=""
                  className={styles.folderThumbnailImage}
                  loading="lazy"
                  onError={(e) => { e.target.style.visibility = 'hidden'; }}
                />
              )}
              <div className={styles.folderThumbnailLabel}>{folder}</div>
            </div>
          );
        })}
      </div>
    );
  }, [currentCase, isMobile, handleDragStart, handleMobileDragStart, handleMobileDragMove, 
      handleMobileDragEnd, loadImage, showFolder, enlarged, viewMode, isDraggingFolder]);

  // ==================== FONCTION DE RENDU DU MAIN VIEWER ====================

  const renderMainViewer = useCallback(() => {
    if (isMobile && (viewMode === 3 || viewMode === 4)) {
      return renderViewer('single', styles.singleViewer);
    }

    switch(viewMode) {
      case 1:
        return renderViewer('single', styles.singleViewer);
      
      case 2:
        return (
          <div className={styles.dualViewer}>
            {renderViewer('left', styles.viewerHalf)}
            {renderViewer('right', styles.viewerHalf)}
          </div>
        );
      
      case 3:
        return (
          <div className={styles.tripleViewer}>
            {renderViewer('topLeft', styles.viewerThird)}
            {renderViewer('topRight', styles.viewerThird)}
            {renderViewer('bottomLeft', styles.viewerThird)}
          </div>
        );
      
      case 4:
        return (
          <div className={styles.quadViewer}>
            <div className={styles.quadTop}>
              {renderViewer('topLeft', styles.viewerQuarter)}
              {renderViewer('topRight', styles.viewerQuarter)}
            </div>
            <div className={styles.quadBottom}>
              {renderViewer('bottomLeft', styles.viewerQuarter)}
              {renderViewer('bottomRight', styles.viewerQuarter)}
            </div>
          </div>
        );
      
      default:
        return renderViewer('single', styles.singleViewer);
    }
  }, [viewMode, renderViewer, isMobile]);

  // ==================== FONCTIONS D'AFFICHAGE ====================

  if (caseError || !currentCase) {
    return (
      <div className={`${styles.container} ${styles.waiting}`}>
        {caseError ? <><ErrorMessage message={caseError} /><Link to="/cases-list">Revenir à mes cas</Link></> : <LoadingSpinner />}
      </div>
    );
  }

  const showsNativeSize = mprFolder ? mprNativeSize : nativeSize;
  // L'image de la vue principale : c'est elle que l'on retrouve en ouvrant le PACS.
  const shownImage = () => displayedImages.current[enlarged?.side || { 1: 'single', 2: 'left' }[viewMode] || 'topLeft'] || { folder: mainFolder, index: 0 };
  const canOpenMpr = (currentCase.images?.[mainFolder]?.length || 0) >= MIN_SLICES;
  // Un DICOM indique son plan et son échelle ; pour un JPG, le plan se devine à son nom et se corrige dans les outils.
  const isJpgMpr = Boolean(mprFolder) && !currentCase.images[mprFolder].every(usesDensity);
  const mprLayout = { acquisition: guessAcquisition(mprFolder || ''), reversed: false, ...mprLayouts[mprFolder] };
  const toolFolder = mprFolder || mainFolder;
  const toolUrl = currentCase.images?.[toolFolder]?.[0];
  const needsScale = !usesDensity(toolUrl) || store.peek(toolUrl)?.spacing === null;
  // Le MPR s'ouvre avec le fenêtrage déjà réglé sur cette séquence.
  const windowIn = (folder) => {
    const { center, width } = Object.values(imageControls).find(({ window }) => window?.folder === folder)?.window || {};
    return width ? { center, width } : null;
  };

  const getViewModeText = () => {
    if (isMobile) {
      switch(viewMode) {
        case 1: return '1 vue';
        case 2: return '2 vues';
        default: return '1 vue';
      }
    } else {
      switch(viewMode) {
        case 1: return '1 vue';
        case 2: return '2 vues';
        case 3: return '3 vues';
        case 4: return '4 vues';
        default: return '1 vue';
      }
    }
  };
      
  return (
    <div className={`${styles.container} ${isMobile ? '' : styles.withTools} ${showsNativeSize && !isMobile ? styles.nativeSize : ''}`}>
      <div className={styles.content}>
        <div className={styles.layout}>
          <div className={styles.side}>
            <CaseNav caseDoc={currentCase} sequence={sequence} />
            {renderFolderThumbnails()}
          </div>
          {/* Le viewer reste en place sous le MPR : on le retrouve tel qu'on l'a quitté. */}
          <div id="main-viewer" className={styles.mainViewer} style={mprFolder ? { display: 'none' } : undefined}>
            {renderMainViewer()}
          </div>
          {mprFolder && (
            <MprViewer key={mprFolder} store={store} folder={mprFolder} startPlane={mprPlane} layout={mprLayout}
              showLines={mprLines} onToggleLines={toggleMprLines} negative={negative} annotations={annotations}
              urls={currentCase.images[mprFolder]} startWindow={windowIn(mprFolder)}
              sensitivity={sensitivity} nativeSize={mprNativeSize} />
          )}
        </div>
        <ToolHint annotations={annotations} inMpr={Boolean(mprFolder)} />
        {!isMobile && <ViewerCursors />}
      </div>

      <div className={styles.bottomBar}>
        <div className={styles.shortcutGuide}>
          <div 
            className={styles.shortcutIcon}
            onClick={() => setIsShortcutGuideVisible(!isShortcutGuideVisible)}
            title="Guide des raccourcis"
          >
            ?
          </div>
          {isShortcutGuideVisible && (
            <div className={`${styles.shortcutPopup} ${styles.visible}`}>
              <div className={styles.shortcutTitle}>
                {isMobile ? 'Contrôles tactiles' : 'Raccourcis clavier'}
              </div>
              <ul className={styles.shortcutList}>
                {isMobile ? (
                  <>
                    <li><strong>Tap</strong> Sélectionner séquence</li>
                    <li><strong>Double-tap + Drag</strong> Déplacer l'image</li>
                    <li><strong>Drag</strong> Glisser dossier vers viewer</li>
                    <li><strong>Glisser ↕</strong> Navigation images</li>
                    <li><strong>Pincer</strong> Zoom</li>
                    <li><strong>Bouton</strong> Changer mode</li>
                  </>
                ) : (
                  <>
                    <li><strong>1 (&)</strong> 1 vue</li>
                    <li><strong>2 (é)</strong> 2 vues</li>
                    <li><strong>3 (")</strong> 3 vues</li>
                    <li><strong>4 (')</strong> 4 vues</li>
                    <li><strong>M</strong> Ouvrir le MPR</li>
                    <li><strong>A, C, S</strong> MPR en axial, coronal ou sagittal</li>
                    <li><strong>V</strong> Revenir à la visionneuse</li>
                    <li><strong>↑ ↓</strong> Navigation synchronisée</li>
                    <li><strong>N, P</strong> Cas suivant, cas précédent</li>
                    <li><strong>Double-clic</strong> Afficher une vue seule, puis revenir</li>
                    <li><strong>Shift + clic gauche</strong> Déplacer</li>
                    <li><strong>Clic droit</strong> Zoom</li>
                    <li><strong>Shift + clic droit</strong> Contraste (↔) et Luminosité (↕) ; fenêtrage sur un DICOM</li>
                    <li><strong>Clic gauche dans le MPR</strong> Défiler les coupes, ou déplacer le repère sous la souris</li>
                    <li><strong>R dans le MPR</strong> Afficher ou cacher les repères</li>
                    <li><strong>Coin bas gauche d'une recoupe</strong> La glisser dans la grande vue</li>
                    <li><strong>Outils</strong> Règle, angles, surface, densité, flèche… ; Échap pour annuler</li>
                  </>
                )}
              </ul>
            </div>
          )}
          <ViewerSettings sensitivity={sensitivity} onChange={setSensitivity} isMobile={isMobile} containerRef={containerRef}
            nativeSize={showsNativeSize} onToggleNativeSize={toggleNativeSize} />
          {!isMobile && (
            <ViewerTools annotations={annotations} needsScale={needsScale} negative={negative} onNegative={setNegative}
              mpr={mprFolder ? {
                showLines: mprLines,
                onToggleLines: toggleMprLines,
                layout: isJpgMpr ? mprLayout : null,
                onLayout: (changes) => setMprLayouts({ [mprFolder]: { ...mprLayout, ...changes } })
              } : null} />
          )}
        </div>
        <div className={styles.viewerActions}>
          {/* 🆕 NOUVEAU : Bouton pour les infos cliniques */}
          <button 
            className={styles.responseButton}
            aria-expanded={isClinicalInfoVisible}
            onClick={() => setIsClinicalInfoVisible(!isClinicalInfoVisible)}
            title="Informations cliniques du patient"
          >
            <FileText size={16} aria-hidden="true" />
            Infos<span className={styles.longLabel}>&nbsp;cliniques</span>
          </button>

          {!isMobile && (
            <button
              type="button"
              className={styles.responseButton}
              aria-pressed={Boolean(mprFolder)}
              disabled={!mprFolder && !canOpenMpr}
              title={mprFolder ? 'Revenir aux images (touche V)' : canOpenMpr
                ? 'Recouper la séquence dans les trois plans (touche M)'
                : `Le MPR demande une séquence d'au moins ${MIN_SLICES} coupes`}
              onClick={() => (mprFolder ? setMprFolder(null) : openMpr(mainFolder))}
            >
              <Box size={16} aria-hidden="true" /> {mprFolder ? 'Quitter le MPR' : 'MPR'}
            </button>
          )}
          {!isMobile && (
            <button
              type="button"
              className={styles.responseButton}
              disabled={!currentCase.images?.[mainFolder]?.length}
              title="Ouvrir cet examen dans PACS Cassou, sur cet ordinateur"
              onClick={() => openInPacs(currentCase, shownImage(), (message) => say(message, { error: true }))}
            >
              <MonitorUp size={16} aria-hidden="true" /> PACS
            </button>
          )}
          {!mprFolder && (
            <button
              className={styles.responseButton}
              onClick={cycleViewMode}
            >
              {getViewModeText()}
            </button>
          )}
          <button
            type="button"
            className={styles.responseButton}
            aria-expanded={isResponseVisible}
            title={isResponseVisible ? 'Cacher la réponse' : 'Répondre, puis voir la réponse'}
            onClick={() => { setIsResponseVisible(!isResponseVisible); setResponseOpened(true); }}
          >
            <Eye size={16} aria-hidden="true" /> Réponse
          </button>
          <Link to={`/sheet/${caseId}`} className={styles.sheetLink}>
            Fiche<span className={styles.longLabel}>&nbsp;récapitulative</span>
          </Link>
        </div>
      </div>

      {/* 🆕 NOUVEAU : Popup pour les infos cliniques */}
      {isClinicalInfoVisible && currentCase && (
        <div className={styles.clinicalInfoBox}>
          <div className={styles.clinicalInfoHeader}>
            <h3>Informations cliniques</h3>
            <button 
              onClick={() => setIsClinicalInfoVisible(false)}
              className={styles.closeButton}
              title="Fermer"
            >
              <X size={18} />
            </button>
          </div>
          <div className={styles.clinicalInfoContent}>
            {currentCase.clinicalInfo ? (
              <p>{currentCase.clinicalInfo}</p>
            ) : (
              <p className={styles.noClinicalInfo}>
                Aucune information clinique n'a été renseignée pour ce cas.
              </p>
            )}
          </div>
        </div>
      )}

      {responseOpened && (
        <AnswerPanel caseDoc={currentCase} next={sequence.next} hidden={!isResponseVisible} focus={!isMobile} onClose={() => setIsResponseVisible(false)} />
      )}
    </div>
  );
}

const Viewer = memo(RadiologyViewer);

// Le cadre reste en place d'un cas à l'autre : on garde le plein écran et le nombre de vues.
// Il est sombre dans les deux modes du site : une barre blanche éblouirait à côté des images.
export default function CaseViewer() {
  const { caseId } = useParams();
  const stageRef = useRef(null);
  const [viewMode, setViewMode] = useState(1);
  const theme = themeFor(useContext(ThemeContext)?.palette, true);
  const colors = Object.fromEntries(Object.entries(theme.tw).map(([name, value]) => [`--color-${name}`, value]));
  return (
    <ThemeProvider theme={theme}>
      <div ref={stageRef} className={styles.stage} style={colors}>
        <Viewer key={caseId} caseId={caseId} containerRef={stageRef} viewMode={viewMode} setViewMode={setViewMode} />
      </div>
    </ThemeProvider>
  );
}
