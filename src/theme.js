// src/theme.js
// =============================================================================
// IDENTITÉ VISUELLE DE RIFIM — « Feuille claire ».
//
// Le menu est posé sur un fond teinté, la page est une grande feuille arrondie,
// les images médicales sont toujours sur fond noir.
//
// Chaque palette se résume à une teinte et à une couleur d'action. Les clartés
// sont communes à toutes : le contraste est donc le même partout, en clair
// comme en sombre. Pour ajouter une palette, ajouter une ligne à PALETTES.
// =============================================================================

const FONT = "'Figtree Variable', Figtree, 'Segoe UI', system-ui, sans-serif";

// hue : teinte de l'interface ; chroma : intensité (1 = bleu du logo) ;
// action : [teinte, intensité] des boutons principaux.
export const PALETTES = [
  { id: 'rifim', name: 'Bleu RIFIM', hue: 248, chroma: 1, action: [38, 0.15] },
  { id: 'ocean', name: 'Océan', hue: 212, chroma: 0.85, action: [30, 0.15] },
  { id: 'sage', name: 'Vert sauge', hue: 158, chroma: 0.55, action: [50, 0.13] },
  { id: 'forest', name: 'Forêt', hue: 145, chroma: 1, action: [65, 0.12] },
  { id: 'champagne', name: 'Sable', hue: 82, chroma: 0.7, action: [38, 0.14] },
  { id: 'terracotta', name: 'Terre cuite', hue: 42, chroma: 1, action: [248, 0.11] },
  { id: 'bordeaux', name: 'Bordeaux', hue: 12, chroma: 1.05, action: [55, 0.13] },
  { id: 'plum', name: 'Prune', hue: 330, chroma: 1, action: [35, 0.15] },
  { id: 'blueberry', name: 'Myrtille', hue: 284, chroma: 1.15, action: [18, 0.16] },
  { id: 'graphite', name: 'Graphite', hue: 250, chroma: 0.12, action: [38, 0.15] },
];

export const DEFAULT_PALETTE = 'rifim';
export const paletteOf = (id) => PALETTES.find((p) => p.id === id) || PALETTES[0];

// ------------------------------------------------- OKLCH vers rouge, vert, bleu
const toLinear = (l, c, h) => {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
};

// Une couleur hors de portée de l'écran est adoucie, jamais déformée.
const rgb = (l, c, h) => {
  let chroma = c;
  let channels = toLinear(l, chroma, h);
  while (chroma > 0 && channels.some((v) => v < -0.0005 || v > 1.0005)) {
    chroma = Math.max(0, chroma - 0.004);
    channels = toLinear(l, chroma, h);
  }
  return channels.map((v) => {
    const x = Math.min(1, Math.max(0, v));
    return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  });
};
const hex = (l, c, h) => `#${rgb(l, c, h).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const triplet = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(' ');

const radii = { sm: '7px', md: '10px', lg: '12px', xl: '14px', sheet: '18px', full: '999px', button: '10px', card: '14px' };

function build({ hue, chroma, action: [actionHue, actionChroma] }, dark) {
  const tone = (l, c) => hex(l, c * chroma, hue);
  const c = dark ? {
    nav: tone(0.17, 0.028), navText: tone(0.84, 0.03), navMuted: tone(0.67, 0.035), navHover: tone(0.26, 0.04),
    navActive: tone(0.41, 0.085), navActiveText: '#ffffff',
    page: tone(0.225, 0.03), tint: tone(0.27, 0.036), segment: tone(0.285, 0.038), segmentOn: tone(0.42, 0.06), selected: tone(0.33, 0.055),
    ink: tone(0.95, 0.012), soft: tone(0.77, 0.03), faint: tone(0.67, 0.032),
    rule: tone(0.33, 0.035), ruleSoft: tone(0.285, 0.034), control: tone(0.47, 0.045), field: tone(0.195, 0.028),
    accent: tone(0.8, 0.09), accentStrong: tone(0.88, 0.06), onAccent: tone(0.2, 0.05),
    action: hex(0.7, actionChroma * 0.95, actionHue), actionHover: hex(0.76, actionChroma * 0.85, actionHue), onAction: hex(0.19, 0.04, actionHue),
    clay: hex(0.77, actionChroma * 0.75, actionHue),
    success: '#7cc79d', warning: '#e5b761', error: '#f59d94', errorTint: '#3a2022',
    scrim: 'rgba(0, 0, 0, 0.66)', menu: '0 12px 40px rgba(0, 0, 0, 0.55)', lift: '0 1px 3px rgba(0, 0, 0, 0.4)',
  } : {
    nav: tone(0.912, 0.018), navText: tone(0.4, 0.06), navMuted: tone(0.48, 0.045), navHover: 'rgba(255, 255, 255, 0.55)',
    navActive: tone(0.36, 0.09), navActiveText: '#ffffff',
    page: '#ffffff', tint: tone(0.968, 0.008), segment: tone(0.945, 0.013), segmentOn: '#ffffff', selected: tone(0.94, 0.019),
    ink: tone(0.26, 0.045), soft: tone(0.48, 0.035), faint: tone(0.55, 0.03),
    rule: tone(0.915, 0.012), ruleSoft: tone(0.945, 0.009), control: tone(0.78, 0.022), field: '#ffffff',
    accent: tone(0.38, 0.095), accentStrong: tone(0.29, 0.08), onAccent: '#ffffff',
    action: hex(0.56, actionChroma, actionHue), actionHover: hex(0.5, actionChroma, actionHue), onAction: '#ffffff',
    clay: hex(0.52, actionChroma, actionHue),
    success: '#1c6a42', warning: '#855300', error: '#b0261c', errorTint: '#fbefed',
    scrim: 'rgba(10, 20, 32, 0.5)', menu: '0 12px 40px rgba(16, 39, 61, 0.2)', lift: '0 1px 3px rgba(16, 39, 61, 0.2)',
  };

  return {
    name: dark ? 'dark' : 'light',
    fonts: { heading: FONT, body: FONT },
    radii,
    borderRadius: radii,
    spacing: { xs: '0.25rem', sm: '0.5rem', md: '0.75rem', lg: '1rem', xl: '1.5rem', xxl: '2rem' },
    film: '#000000', // fond des images, identique dans les deux modes

    // Le menu et ce qui entoure la feuille.
    nav: c.nav, navText: c.navText, navMuted: c.navMuted, navHover: c.navHover, navActive: c.navActive, navActiveText: c.navActiveText,

    // La feuille.
    background: c.page, backgroundSolid: c.page, surface: c.page, card: c.page,
    backgroundSecondary: c.tint, cardSecondary: c.segment, cardHover: c.selected,
    segment: c.segment, segmentOn: c.segmentOn, selected: c.selected,
    inputBackground: c.field,
    hover: c.tint, active: c.selected,

    text: c.ink, textSecondary: c.soft, textLight: c.faint, textInverse: c.page, disabled: c.faint,
    border: c.rule, borderLight: c.ruleSoft, borderControl: c.control, borderFocus: c.accent,

    // primary : liens, coches, sélection. action : le bouton principal d'une page.
    primary: c.accent, primaryHover: c.accentStrong, buttonText: c.onAccent,
    secondary: c.accent, secondaryHover: c.accentStrong, accent: c.clay,
    action: c.action, actionHover: c.actionHover, actionText: c.onAction,
    categories: { questionnaire: c.accent, cases: c.accent, protocol: c.accent },
    charts: [c.accent, c.action, c.control, c.soft, c.faint],

    success: c.success, successLight: c.tint,
    warning: c.warning, warningLight: c.tint,
    error: c.error, errorLight: c.errorTint, errorText: c.error, errorBorder: c.error, errorHover: c.error,
    info: c.accent, infoLight: c.tint,
    focus: `${c.accent}33`,

    shadows: { card: 'none', cardHover: 'none', button: 'none', lift: c.lift, menu: c.menu },
    shadow: 'transparent', shadowMedium: 'transparent', shadowStrong: c.scrim,

    // Couleurs lues par Tailwind et par la feuille de style du viewer.
    tw: {
      primary: triplet(c.accent), secondary: triplet(c.accent), accent: triplet(c.action),
      background: triplet(c.page), surface: triplet(c.page), text: triplet(c.ink), border: triplet(c.rule),
    },
  };
}

const cache = {};
export function themeFor(paletteId, dark) {
  const palette = paletteOf(paletteId);
  const key = `${palette.id}-${dark ? 'dark' : 'light'}`;
  cache[key] = cache[key] || { ...build(palette, dark), palette: palette.id };
  return cache[key];
}

export const lightTheme = themeFor(DEFAULT_PALETTE, false);
export const darkTheme = themeFor(DEFAULT_PALETTE, true);
