export const SIZE_STORAGE_KEY = 'rifim.viewer.size.v1';

// Taille réelle par défaut ; seul le choix « ajuster à l'écran » est mémorisé comme tel.
export function readNativeSize() {
  try {
    return localStorage.getItem(SIZE_STORAGE_KEY) !== 'fit';
  } catch {
    return true;
  }
}

// Taille CSS à laquelle un pixel de l'image couvre un nombre entier de pixels de l'écran :
// un seul en général (même si Windows est réglé à 125 ou 150 %), deux sur un écran Retina,
// où l'image serait sinon minuscule. Toute autre valeur obligerait à recalculer l'image.
export function nativeCssSize(pixels, ratio = window.devicePixelRatio || 1) {
  return pixels * Math.max(1, Math.floor(ratio + 0.25)) / ratio;
}

// Donne au style « taille réelle » les dimensions de l'image affichée (balise <img> ou <canvas>).
export function setNativeSize(element) {
  const width = element?.naturalWidth || element?.width;
  const height = element?.naturalHeight || element?.height;
  if (!width || !height) return;
  element.style.setProperty('--native-width', `${nativeCssSize(width)}px`);
  element.style.setProperty('--native-height', `${nativeCssSize(height)}px`);
}
