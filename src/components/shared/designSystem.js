// Briques communes : gabarit de page, titres, boutons, champs, images.
import { css } from 'styled-components';

export const pageLayout = css`
  width: 100%;
  min-width: 0;
  color: ${({ theme }) => theme.text};
`;

// Le titre et ses boutons sur une ligne, la phrase d'introduction dessous.
export const pageHeading = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.9rem;
  margin-bottom: 1.25rem;
`;

export const pageTitle = css`
  font-family: ${({ theme }) => theme.fonts.heading};
  font-size: clamp(1.6rem, 1.35rem + 0.8vw, 2rem);
  font-weight: 600;
  letter-spacing: -0.022em;
  line-height: 1.14;
  color: ${({ theme }) => theme.text};
  margin: 0;
  overflow-wrap: anywhere;
`;

export const lede = css`
  flex: 1 0 100%;
  margin: 0;
  color: ${({ theme }) => theme.textSecondary};
  font-size: 1.03125rem;
`;

export const sectionTitle = css`
  margin: 0 0 0.9rem;
  font-size: 1.375rem;
  font-weight: 600;
`;

// Partie d'une page : un filet clair au-dessus, pas de boîte.
export const section = css`
  margin-top: 2.25rem;
  padding-top: 1.75rem;
  border-top: 1px solid ${({ theme }) => theme.border};
  > h2 { ${sectionTitle} }
`;

const buttonBase = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  min-width: 0;
  min-height: 40px;
  padding: 0.4rem 1rem;
  border: 0;
  border-radius: ${({ theme }) => theme.radii.button};
  font: inherit;
  font-weight: 550;
  line-height: 1.25;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
  svg { width: 17px; height: 17px; flex-shrink: 0; stroke-width: 2; }
  &:disabled { opacity: 0.5; cursor: not-allowed; }
  @media (pointer: coarse) { min-height: 44px; }
`;

export const control = css`
  ${buttonBase}
  background: ${({ theme }) => theme.segment};
  color: ${({ theme }) => theme.text};
  &:hover:not(:disabled) { background: ${({ theme }) => (theme.name === 'dark' ? theme.segmentOn : theme.selected)}; color: ${({ theme }) => theme.text}; }
`;

export const primaryControl = css`
  ${buttonBase}
  background: ${({ theme }) => theme.action};
  color: ${({ theme }) => theme.actionText};
  font-weight: 600;
  &:hover:not(:disabled) { background: ${({ theme }) => theme.actionHover}; color: ${({ theme }) => theme.actionText}; }
`;

// Action secondaire dans une liste : du texte, qui prend un fond au survol.
export const quietControl = css`
  ${buttonBase}
  min-height: 34px;
  padding: 0.3rem 0.6rem;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: none;
  color: ${({ theme }) => theme.textSecondary};
  &:hover:not(:disabled) { background: ${({ theme }) => theme.segment}; color: ${({ theme }) => theme.text}; }
  @media (pointer: coarse) { min-height: 42px; }
`;

export const linkControl = css`
  ${quietControl}
  color: ${({ theme }) => theme.primary};
  font-weight: 600;
  &:hover:not(:disabled) { background: ${({ theme }) => theme.selected}; color: ${({ theme }) => theme.primaryHover}; }
`;

export const dangerControl = css`
  ${quietControl}
  &:hover:not(:disabled) { background: ${({ theme }) => theme.errorLight}; color: ${({ theme }) => theme.error}; }
`;

export const iconControl = css`
  min-width: 34px;
  min-height: 34px;
  padding: 0.25rem;
  @media (pointer: coarse) { min-width: 44px; min-height: 44px; }
`;

export const variantControl = css`
  ${({ variant }) => (variant === 'danger' ? dangerControl : variant === 'secondary' ? quietControl : linkControl)}
`;

// Choix exclusif ou bascule : des boutons côte à côte dans une même barre.
export const segmented = css`
  display: inline-flex;
  max-width: 100%;
  padding: 3px;
  overflow-x: auto;
  scrollbar-width: none;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.segment};
  button {
    flex: none;
    min-height: 36px;
    padding: 0.3rem 0.9rem;
    border: 0;
    border-radius: 9px;
    background: none;
    color: ${({ theme }) => theme.textSecondary};
    font: inherit;
    font-weight: 550;
    white-space: nowrap;
    cursor: pointer;
    &:hover { color: ${({ theme }) => theme.text}; }
    &[aria-pressed='true'] { background: ${({ theme }) => theme.segmentOn}; color: ${({ theme }) => theme.text}; box-shadow: ${({ theme }) => theme.shadows.lift}; }
    @media (pointer: coarse) { min-height: 40px; }
    /* À l'impression, seul le choix en cours reste écrit. */
    @media print { padding: 0; &[aria-pressed='false'] { display: none; } }
  }
`;

// Étiquette : du texte, séparé par des virgules dans la liste qui la contient.
export const tagStyle = css`
  color: ${({ theme }) => theme.textSecondary};
`;

export const tagList = css`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.4rem;
  > span:not(:last-of-type)::after { content: ','; }
`;

export const field = css`
  width: 100%;
  min-height: 42px;
  font: inherit;
  color: ${({ theme }) => theme.text};
  background: ${({ theme }) => theme.inputBackground};
  border: 1px solid ${({ theme }) => theme.borderControl};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: 0.5rem 0.8rem;
`;

// Liste : des lignes qui prennent un fond au survol, décalées pour que le texte
// reste aligné sur le titre de la page.
export const rowList = css`
  list-style: none;
  margin: 0 -12px;
  padding: 0;
`;

export const row = css`
  min-width: 0;
  padding: 0.8rem 12px;
  border-radius: ${({ theme }) => theme.radii.lg};
  &:hover, &:focus-within { background: ${({ theme }) => theme.hover}; }
`;

// Fenêtre posée au-dessus de la page.
export const overlay = css`
  position: fixed;
  inset: 0;
  z-index: 1300;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: ${({ theme }) => theme.shadowStrong};
`;

export const dialog = css`
  max-width: 100%;
  max-height: calc(100dvh - 2rem);
  overflow-y: auto;
  padding: 1.5rem;
  border-radius: ${({ theme }) => theme.radii.sheet};
  background: ${({ theme }) => theme.background};
  color: ${({ theme }) => theme.text};
  box-shadow: ${({ theme }) => theme.shadows.menu};
`;

// Remplir un questionnaire : les questions à gauche, le texte obtenu à droite.
export const fillLayout = css`
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(320px, 0.8fr);
  gap: 0 2.5rem;
  align-items: start;
  @media (max-width: 1024px) { grid-template-columns: minmax(0, 1fr); gap: 2rem; }
`;

export const reportPanel = css`
  min-width: 0;
  padding: 1.1rem 1.25rem 1.25rem;
  border-radius: ${({ theme }) => theme.radii.sheet};
  background: ${({ theme }) => theme.backgroundSecondary};
  h2 { margin: 0 0 0.75rem; font-size: 1.1875rem; }
  @media (min-width: 1025px) { position: sticky; top: calc(var(--sticky-top) + 20px); }
  @media (max-width: 1024px) { padding: 1rem; }
`;

export const reportText = css`
  min-height: 260px;
  max-height: calc(100dvh - 260px);
  overflow-y: auto;
  padding: 0.9rem 1rem;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.background};
  color: ${({ theme }) => theme.text};
  font-size: 1rem;
  line-height: 1.6;
  white-space: pre-wrap;
  @media (max-width: 1024px) { max-height: none; }
`;

// Texte mis en forme par l'éditeur (fiches).
export const richText = css`
  max-width: 820px;
  font-size: 1.03125rem;
  line-height: 1.65;
  h1, h2, h3, h4, h5, h6 { margin: 1.6em 0 0.5em; line-height: 1.25; }
  h1 { font-size: 1.625rem; }
  h2 { font-size: 1.375rem; }
  h3 { font-size: 1.1875rem; }
  h4, h5, h6 { font-size: 1rem; }
  img { max-width: 100%; height: auto; border-radius: ${({ theme }) => theme.radii.xl}; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 0.6rem 1rem 0.6rem 0; text-align: left; vertical-align: top; border-bottom: 1px solid ${({ theme }) => theme.border}; }
  th { font-weight: 600; color: ${({ theme }) => theme.textSecondary}; }
`;

// Barre d'enregistrement qui reste en bas de la feuille.
export const stickyBar = css`
  position: sticky;
  bottom: var(--frame);
  z-index: 5;
  margin-left: calc(-1 * var(--pad-x));
  margin-right: calc(-1 * var(--pad-x));
  padding: 0.75rem var(--pad-x) calc(0.75rem + env(safe-area-inset-bottom));
  background: ${({ theme }) => theme.background};
  border-top: 1px solid ${({ theme }) => theme.border};
`;

// Images médicales : toujours sur fond noir.
export const film = css`
  display: block;
  width: 100%;
  background: ${({ theme }) => theme.film};
  object-fit: contain;
`;
