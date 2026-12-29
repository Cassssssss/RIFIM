// Fenêtrage : « center » et « width » sont exprimés dans l'unité de l'image (UH pour un scanner).

export const WINDOWS = {
  default: { label: "Fenêtre de l'examen" },
  soft: { label: 'Parties molles', center: 40, width: 400 },
  lung: { label: 'Poumon', center: -600, width: 1500 },
  bone: { label: 'Os', center: 400, width: 1800 },
  brain: { label: 'Cérébral', center: 40, width: 80 },
  vessels: { label: 'Vasculaire', center: 200, width: 700 }
};

export const presetOf = (window) => {
  if (!window) return 'default';
  const match = Object.entries(WINDOWS).find(([, { center, width }]) => center === window.center && width === window.width);
  return match ? match[0] : 'custom';
};

// Même geste que pour le contraste des JPG : vers la droite, plus de contraste ; vers le haut, plus clair.
// Le pas suit la largeur : on règle aussi finement un cerveau (80 UH) qu'un poumon (1500 UH).
export const adjustWindow = ({ center, width }, deltaX, deltaY, sensitivity = 1) => ({
  center: center - deltaY * sensitivity * width * 0.003,
  width: Math.max(1, Math.min(65536, width * Math.exp(-deltaX * sensitivity * 0.005)))
});

export const describeWindow = ({ center, width }) => `Centre ${Math.round(center)} · Largeur ${Math.round(width)}`;
