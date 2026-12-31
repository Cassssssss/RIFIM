// Éléments communs à toutes les pages.
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { MoreHorizontal } from 'lucide-react';
import {
  control, dangerControl, field, lede, linkControl, pageHeading, pageLayout,
  pageTitle, primaryControl, quietControl, row, rowList, segmented,
} from './designSystem';

export const Page = styled.div`${pageLayout}`;

// Page qui va jusqu'aux bords de la feuille (accueil, protocoles).
export const FullSheet = styled.div`
  margin: calc(-1 * var(--pad-t)) calc(-1 * var(--pad-x)) calc(-1 * var(--pad-b));
  min-height: var(--pane-h);
`;

const Heading = styled.header`
  ${pageHeading}
  h1 { ${pageTitle} margin-right: auto; }
  > p { ${lede} }
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.4rem;
`;

export function PageHead({ title, lede: intro, children }) {
  return (
    <Heading>
      <h1>{title}</h1>
      {children && <Actions>{children}</Actions>}
      {intro && <p>{intro}</p>}
    </Heading>
  );
}

const ListBar = styled.header`
  position: sticky;
  top: var(--sticky-top);
  z-index: 40;
  margin: calc(-1 * var(--pad-t)) calc(-1 * var(--pad-x)) 0.6rem;
  padding: 18px var(--pad-x) 12px;
  background: ${({ theme }) => theme.background};
  > div { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 0.75rem; }
  > div + div { margin-top: 0.75rem; }
  h1 { ${pageTitle} margin-right: auto; }
  input[type='search'] { width: 300px; }
  .count { margin-left: auto; color: ${({ theme }) => theme.textSecondary}; white-space: nowrap; }
  @media (max-width: 900px) {
    position: static;
    padding-top: 16px;
    input[type='search'] { order: 3; width: 100%; }
    .count { display: none; }
  }
`;

// En-tête d'une liste : titre, recherche et bouton principal, puis les filtres.
// Il reste en haut de la feuille pendant qu'on fait défiler.
export function ListHead({ title, search, action, filters, count }) {
  return (
    <ListBar>
      <div>
        <h1>{title}</h1>
        {search}
        {action}
      </div>
      {(filters || count) && (
        <div>
          {filters}
          {count && <span className="count">{count}</span>}
        </div>
      )}
    </ListBar>
  );
}

const typed = (p) => ({ type: p.type || 'button' });
export const ActionLink = styled(Link)`${primaryControl}`;
export const TextLink = styled(Link)`${linkControl}`;
export const TextButton = styled.button.attrs(typed)`${linkControl}`;
export const QuietLink = styled(Link)`${quietControl}`;
export const QuietButton = styled.button.attrs(typed)`${quietControl}`;
export const DangerButton = styled.button.attrs(typed)`${dangerControl}`;
export const Button = styled.button.attrs(typed)`${control}`;
export const ButtonLink = styled(Link)`${control}`;
export const PrimaryButton = styled.button.attrs(typed)`${primaryControl}`;

const Segments = styled.div`${segmented}`;

/**
 * options : [{ value, label }]. `value` peut être une liste : plusieurs boutons
 * sont alors allumés à la fois.
 */
export function Segmented({ options, value, onChange, label, className }) {
  const on = (option) => (Array.isArray(value) ? value.includes(option.value) : value === option.value);
  return (
    <Segments role="group" aria-label={label} className={className}>
      {options.map((option) => (
        <button key={String(option.value)} type="button" aria-label={option.hint} title={option.hint} aria-pressed={on(option)} onClick={() => onChange(option.value)}>{option.label}</button>
      ))}
    </Segments>
  );
}

const Search = styled.input`
  ${field}
  &::-webkit-search-cancel-button { cursor: pointer; }
`;

export function SearchField({ value, onChange, label, ...rest }) {
  return (
    <Search
      type="search"
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      {...rest}
    />
  );
}

// ------------------------------------------------------------ menu déroulant

const MenuBox = styled.div`
  position: relative;
  flex: none;
`;

export const MenuPanel = styled.div`
  position: absolute;
  top: calc(100% + 6px);
  ${({ $align }) => ($align === 'right' ? 'right: 0;' : 'left: 0;')}
  z-index: 60;
  min-width: 210px;
  max-width: min(320px, calc(100vw - 32px));
  max-height: min(420px, 60vh);
  overflow-y: auto;
  padding: 6px;
  border-radius: ${({ theme }) => theme.radii.xl};
  background: ${({ theme }) => theme.background};
  box-shadow: ${({ theme }) => theme.shadows.menu}, 0 0 0 1px ${({ theme }) => theme.border};
  > a, > button { ${quietControl} display: flex; width: 100%; min-height: 40px; padding: 0.4rem 0.75rem; justify-content: flex-start; color: ${({ theme }) => theme.text}; font-weight: 450; text-align: left; }
  > .danger { color: ${({ theme }) => theme.error}; &:hover:not(:disabled) { background: ${({ theme }) => theme.errorLight}; color: ${({ theme }) => theme.error}; } }
`;

// Ouvre un panneau sous un bouton ; se ferme au clic dehors et avec Échap.
export function usePopover() {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.type === 'keydown') {
        if (e.key !== 'Escape') return;
        box.current?.querySelector('button')?.focus();
      } else if (box.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  return { open, setOpen, box };
}

export function MoreMenu({ label = "Plus d'actions", children }) {
  const { open, setOpen, box } = usePopover();
  return (
    <MenuBox ref={box}>
      <QuietButton aria-label={label} title={label} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}><MoreHorizontal /></QuietButton>
      {open && <MenuPanel $align="right" onClick={() => setOpen(false)}>{children}</MenuPanel>}
    </MenuBox>
  );
}

export { MenuBox };

// --------------------------------------------------------------------- listes

export const Rows = styled.ul`${rowList}`;
export const Row = styled.li`${row}`;

export const RowTitle = styled(Link)`
  display: inline-block;
  max-width: 100%;
  font-size: 1.0625rem;
  font-weight: 600;
  line-height: 1.35;
  color: ${({ theme }) => theme.text};
  text-decoration: none;
  overflow-wrap: anywhere;
  &:hover { color: ${({ theme }) => theme.primary}; }
`;

const MetaLine = styled.p`
  margin: 0.1rem 0 0;
  color: ${({ theme }) => theme.textSecondary};
`;

// Une ligne de renseignements, écrite comme une phrase : « IRM, Genou. Privé. »
export function Meta({ items, className }) {
  const parts = items.filter(Boolean).map((part) => (typeof part === 'string' ? part.charAt(0).toUpperCase() + part.slice(1) : part));
  if (!parts.length) return null;
  return (
    <MetaLine className={className}>
      {parts.map((part, i) => <React.Fragment key={i}>{i > 0 && ' '}{part}.</React.Fragment>)}
    </MetaLine>
  );
}

export const Count = styled.p`
  margin: 0 0 0.5rem;
  color: ${({ theme }) => theme.textSecondary};
`;

const Note = styled.div`
  max-width: 62ch;
  padding: 1.5rem 0;
  color: ${({ theme, $error }) => ($error ? theme.error : theme.textSecondary)};
  h2, h3 { margin: 0 0 0.25rem; font-size: 1.25rem; color: ${({ theme, $error }) => ($error ? theme.error : theme.text)}; }
  p { margin: 0; }
`;

export function Notice({ title, children, error, ...rest }) {
  return (
    <Note $error={error} role={error ? 'alert' : undefined} {...rest}>
      {title && <h2>{title}</h2>}
      {children && <p>{children}</p>}
    </Note>
  );
}

const PagerBox = styled.nav`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.6rem;
  margin-top: 1.75rem;
  color: ${({ theme }) => theme.textSecondary};
  > span { margin-right: 0.4rem; }
`;

export function Pager({ page, total, onChange }) {
  if (!total || total <= 1) return null;
  return (
    <PagerBox aria-label="Pages">
      <span>Page {page} sur {total}</span>
      <Button onClick={() => onChange(page - 1)} disabled={page <= 1}>Précédente</Button>
      <Button onClick={() => onChange(page + 1)} disabled={page >= total}>Suivante</Button>
    </PagerBox>
  );
}

export const formatDate = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};

// « Aujourd'hui », « Hier », « Lundi », puis « 12 déc. »
export const formatDay = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((start(new Date()) - start(date)) / 86400000);
  if (days <= 0) return 'Aujourd’hui';
  if (days === 1) return 'Hier';
  if (days < 7) { const name = date.toLocaleDateString('fr-FR', { weekday: 'long' }); return name.charAt(0).toUpperCase() + name.slice(1); }
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
};

export const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
