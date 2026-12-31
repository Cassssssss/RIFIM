// src/GlobalStyle.js — règles communes à tout le site.
import { createGlobalStyle } from 'styled-components';

const GlobalStyle = createGlobalStyle`
  *, *::before, *::after { box-sizing: border-box; }

  :root {
    /* Gabarit : --app-rail-w et --app-topbar-h sont publiés par le menu. */
    --frame: 10px;
    --sheet-radius: ${({ theme }) => theme.radii.sheet};
    --pad-x: 32px;
    --pad-t: 26px;
    --pad-b: 72px;
    --sticky-top: calc(var(--app-topbar-h, 0px) + var(--frame));
    --pane-h: calc(100dvh - var(--app-topbar-h, 0px) - 2 * var(--frame));
    @media (max-width: 900px) { --frame: 0px; --sheet-radius: 0px; --pad-x: 16px; --pad-t: 18px; --pad-b: 56px; }

    /* Lues par quelques feuilles de style anciennes. */
    --background-color: ${({ theme }) => theme.background};
    --text-color: ${({ theme }) => theme.text};
    --border-color: ${({ theme }) => theme.border};
    --card-color: ${({ theme }) => theme.card};
    --card-background: ${({ theme }) => theme.card};
    --card-tertiary-color: ${({ theme }) => theme.cardSecondary};
    --border-color-light: ${({ theme }) => theme.borderLight};
    --primary-color: ${({ theme }) => theme.primary};
    --primary-color-light: ${({ theme }) => theme.cardSecondary};
    --secondary-color: ${({ theme }) => theme.primaryHover};
    --button-text-color: ${({ theme }) => theme.buttonText};
    --header-text: ${({ theme }) => theme.text};
  }

  html, html[data-theme='dark'] {
    color-scheme: ${({ theme }) => theme.name};
    background: ${({ theme }) => theme.nav};
    /* Un lien vers une séquence ne doit pas finir caché sous le bord. */
    scroll-padding-top: calc(var(--sticky-top) + 1rem);
  }

  body {
    margin: 0;
    background: ${({ theme }) => theme.nav};
    color: ${({ theme }) => theme.text};
    font-family: ${({ theme }) => theme.fonts.body};
    font-size: 0.96875rem;
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    padding-left: env(safe-area-inset-left);
    padding-right: env(safe-area-inset-right);
  }

  /* ---------- La feuille ---------- */
  .app-shell { min-height: 100vh; padding-top: var(--app-topbar-h, 0px); }

  .app-shell > main {
    min-width: 0;
    min-height: calc(100dvh - var(--app-topbar-h, 0px));
    margin: 0 var(--frame) 0 var(--app-rail-w, 0px);
    padding: calc(var(--frame) + var(--pad-t)) var(--pad-x) calc(var(--frame) + var(--pad-b));
    background: ${({ theme }) => theme.background};
  }

  /* Cadre fixe aux coins arrondis : la page défile dessous, comme une feuille
     posée sur un bureau. Il ne reçoit jamais la souris. */
  .app-shell::after {
    content: '';
    position: fixed;
    inset: var(--frame) var(--frame) var(--frame) var(--app-rail-w, 0px);
    z-index: 90;
    border-radius: var(--sheet-radius);
    box-shadow: 0 0 0 40px ${({ theme }) => theme.nav};
    pointer-events: none;
    @media (max-width: 900px) { display: none; }
  }

  /* ---------- Texte ---------- */
  h1, h2, h3, h4, h5, h6 {
    margin: 0;
    color: ${({ theme }) => theme.text};
    font-family: ${({ theme }) => theme.fonts.heading};
    font-weight: 600;
    letter-spacing: -0.015em;
    line-height: 1.2;
    text-wrap: balance;
  }
  p { margin: 0; }

  a {
    color: ${({ theme }) => theme.primary};
    text-decoration-color: ${({ theme }) => theme.borderControl};
    text-underline-offset: 0.18em;
    text-decoration-thickness: 1px;
  }

  ::selection { background: ${({ theme }) => theme.focus}; }

  :focus-visible {
    outline: 2px solid ${({ theme }) => theme.action};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.sm};
  }

  /* ---------- Formulaires ---------- */
  button { font-family: inherit; cursor: pointer; }
  button:disabled { cursor: not-allowed; }

  /* :where() garde une priorité minimale : chaque composant reste maître chez lui. */
  input:where(:not([type='checkbox'], [type='radio'], [type='range'], [type='color'], [type='file'])),
  textarea, select {
    font: inherit;
    color: ${({ theme }) => theme.text};
    background-color: ${({ theme }) => theme.inputBackground};
    border: 1px solid ${({ theme }) => theme.borderControl};
    border-radius: ${({ theme }) => theme.radii.md};
    padding: 0.55rem 0.8rem;
  }
  select {
    appearance: none;
    padding-right: 2.2rem !important;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%23${({ theme }) => theme.textSecondary.slice(1)}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4 6 4 4 4-4'/%3E%3C/svg%3E") !important;
    background-repeat: no-repeat !important;
    background-position: right 0.7rem center !important;
  }
  input:focus-visible, textarea:focus-visible, select:focus-visible {
    outline: 2px solid ${({ theme }) => theme.primary};
    outline-offset: -1px;
    border-color: ${({ theme }) => theme.primary};
  }
  input::placeholder, textarea::placeholder { color: ${({ theme }) => theme.textLight}; opacity: 1; }
  input[type='checkbox'], input[type='radio'], input[type='range'] { accent-color: ${({ theme }) => theme.primary}; }
  /* Case vide : aux couleurs du site (le navigateur met un gris brun en mode sombre). */
  input[type='checkbox']:not(:checked, :indeterminate), input[type='radio']:not(:checked) {
    appearance: none !important;
    background: ${({ theme }) => theme.inputBackground};
    border: 1.5px solid ${({ theme }) => theme.borderControl};
    border-radius: 4px;
  }
  input[type='radio']:not(:checked) { border-radius: 50%; }
  input:where([type='checkbox'], [type='radio']) { width: 16px; height: 16px; flex-shrink: 0; }

  /* ---------- Défilement ---------- */
  * { scrollbar-width: thin; scrollbar-color: ${({ theme }) => theme.borderControl} transparent; }

  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }

  @media print {
    :root { --frame: 0px; --pad-x: 0px; --pad-t: 0px; --pad-b: 0px; }
    html, body { background: #fff !important; }
    .app-shell { padding-top: 0; }
    .app-shell::after { display: none; }
    .app-shell > main { margin: 0; padding: 0; background: #fff; }
    /* Quel que soit le mode, on imprime en noir sur blanc. */
    .app-shell > main * { color: #111 !important; background-color: transparent !important; border-color: #bbb !important; box-shadow: none !important; }
  }
`;

export default GlobalStyle;
