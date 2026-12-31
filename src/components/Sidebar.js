// src/components/Sidebar.js — menu latéral, et barre du haut sur téléphone.
//
// La largeur réelle du menu est publiée dans --app-rail-w et la hauteur de la
// barre mobile dans --app-topbar-h : GlobalStyle et le viewer s'y calent.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import styled from 'styled-components';
import { House, LogOut, Menu, Palette, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import axios from '../utils/axiosConfig';
import { useRecents } from '../utils/recents';
import { SECTIONS, sectionFor } from '../navigation';
import RifimLogo from './shared/Logo';
import Appearance from './Appearance';

const WIDE = 236;
const NARROW = 74;
const TOPBAR = 58;
const MOBILE = '(max-width: 900px)';

const Rail = styled.aside`
  position: fixed;
  inset: 0 auto 0 0;
  z-index: 95;
  display: flex;
  flex-direction: column;
  width: ${({ $folded }) => ($folded ? NARROW : WIDE)}px;
  padding: 16px 12px 14px;
  overflow-y: auto;
  color: ${({ theme }) => theme.navText};
  @media (max-width: 900px) { display: none; }
  @media print { display: none; }
`;

const Head = styled.div`
  display: flex;
  flex-direction: ${({ $folded }) => ($folded ? 'column' : 'row')};
  align-items: center;
  gap: 8px;
  margin: 0 0 18px ${({ $folded }) => ($folded ? 0 : 6)}px;
`;

const Brand = styled(Link)`
  display: flex;
  align-items: center;
  gap: 9px;
  margin-right: auto;
  color: ${({ theme }) => (theme.name === 'dark' ? theme.text : theme.navActive)};
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: -0.01em;
  text-decoration: none;
  ${({ $folded }) => $folded && 'margin: 0 auto;'}
`;

const IconButton = styled.button`
  display: grid;
  place-items: center;
  flex: none;
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: none;
  color: ${({ theme }) => theme.navMuted};
  svg { width: 19px; height: 19px; }
  &:hover { background: ${({ theme }) => theme.navHover}; color: ${({ theme }) => theme.navText}; }
  @media (max-width: 900px) { width: 44px; height: 44px; svg { width: 23px; height: 23px; } }
`;

const Nav = styled.nav`
  display: grid;
  gap: 3px;
`;

const itemStyle = ({ theme, $folded }) => `
  display: flex;
  align-items: center;
  justify-content: ${$folded ? 'center' : 'flex-start'};
  gap: 11px;
  width: 100%;
  min-height: 40px;
  padding: 8px 12px;
  border: 0;
  border-radius: ${theme.radii.md};
  background: none;
  color: ${theme.navText};
  font-size: 0.96875rem;
  font-weight: 500;
  text-align: left;
  text-decoration: none;
  svg { flex: none; width: 20px; height: 20px; stroke-width: 1.8; }
  small { margin-left: auto; font-size: 0.875rem; font-variant-numeric: tabular-nums; opacity: 0.8; }
  &:hover { background: ${theme.navHover}; }
  &[aria-current='page'], &[aria-current='true'], &[aria-current='page']:hover, &[aria-current='true']:hover { background: ${theme.navActive}; color: ${theme.navActiveText}; }
`;
const Item = styled(Link)`${itemStyle}`;
const ItemButton = styled.button`${itemStyle} &[aria-expanded='true'] { background: ${({ theme }) => theme.navHover}; }`;

const Sub = styled.div`
  display: grid;
  gap: 1px;
  margin: 2px 0 7px;
  a {
    padding: 6px 4px 6px 43px;
    border-radius: ${({ theme }) => theme.radii.md};
    color: ${({ theme }) => theme.navMuted};
    font-size: 0.90625rem;
    text-decoration: none;
    &:hover { background: ${({ theme }) => theme.navHover}; color: ${({ theme }) => theme.navText}; }
    &.active { color: ${({ theme }) => (theme.name === 'dark' ? theme.text : theme.navActive)}; font-weight: 650; }
  }
`;

const Recents = styled.div`
  margin-top: 20px;
  p { margin: 0 12px 5px; color: ${({ theme }) => theme.navMuted}; font-size: 0.875rem; }
  a {
    display: block;
    padding: 7px 12px;
    overflow: hidden;
    border-radius: ${({ theme }) => theme.radii.md};
    color: ${({ theme }) => theme.navText};
    font-weight: 500;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
    &:hover { background: ${({ theme }) => theme.navHover}; }
  }
`;

const Foot = styled.div`
  display: grid;
  gap: 3px;
  margin-top: auto;
  padding-top: 18px;
`;

const User = styled.div`
  display: flex;
  align-items: center;
  justify-content: ${({ $folded }) => ($folded ? 'center' : 'space-between')};
  min-height: 40px;
  padding-left: ${({ $folded }) => ($folded ? 0 : 12)}px;
  span { overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
`;

const Popover = styled.div`
  position: fixed;
  left: ${({ $left }) => $left}px;
  bottom: 18px;
  z-index: 1300;
  width: 344px;
  max-height: calc(100dvh - 36px);
  overflow-y: auto;
  padding: 14px;
  border-radius: ${({ theme }) => theme.radii.xl};
  background: ${({ theme }) => theme.background};
  color: ${({ theme }) => theme.text};
  box-shadow: ${({ theme }) => theme.shadows.menu};
`;

const TopBar = styled.header`
  display: none;
  @media (max-width: 900px) {
    position: fixed;
    inset: 0 0 auto 0;
    z-index: 1000;
    display: flex;
    align-items: center;
    height: ${TOPBAR}px;
    padding: 0 4px 0 10px;
    background: ${({ theme }) => theme.nav};
    color: ${({ theme }) => theme.navText};
  }
  nav { display: flex; min-width: 0; margin: 0 auto 0 4px; }
  nav a {
    padding: 8px 9px;
    border-radius: ${({ theme }) => theme.radii.md};
    color: inherit;
    font-size: 0.90625rem;
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    &[aria-current] { background: ${({ theme }) => theme.navActive}; color: ${({ theme }) => theme.navActiveText}; }
  }
  @media (max-width: 350px) { nav a { padding: 8px 6px; font-size: 0.84375rem; } }
  @media print { display: none; }
`;

const Sheet = styled.div`
  position: fixed;
  inset: ${TOPBAR}px 0 0 0;
  z-index: 999;
  overflow-y: auto;
  padding: 18px 16px calc(28px + env(safe-area-inset-bottom));
  background: ${({ theme }) => theme.background};
  h2 { margin: 22px 0 4px; font-size: 1.125rem; }
  h2:first-child { margin-top: 0; }
  > a, > button {
    display: block;
    width: 100%;
    padding: 11px 12px;
    border: 0;
    border-radius: ${({ theme }) => theme.radii.md};
    background: none;
    color: ${({ theme }) => theme.text};
    font-size: 1.0625rem;
    text-align: left;
    text-decoration: none;
  }
  > a.active { background: ${({ theme }) => theme.selected}; font-weight: 600; }
  @media (min-width: 901px) { display: none; }
`;

// Le nombre de contenus par rubrique. Relu après chaque création ou suppression.
function useCounts() {
  const [counts, setCounts] = useState({});

  const refresh = useCallback(async (section) => {
    try {
      // Une page d'un seul élément : le nombre de pages est le nombre d'éléments.
      const { data } = await axios.get(section.counts, { params: { page: 1, limit: 1 } });
      if (Number.isFinite(data?.totalPages)) setCounts((c) => ({ ...c, [section.id]: data.totalPages }));
    } catch (error) { /* le menu reste utilisable sans les nombres */ }
  }, []);

  useEffect(() => {
    const counted = SECTIONS.filter((s) => s.counts);
    counted.forEach(refresh);
    const id = axios.interceptors.response.use((response) => {
      const { method, url = '' } = response.config || {};
      if (method === 'post' || method === 'delete') {
        const touched = counted.find((s) => url.startsWith(s.counts.replace('/my', '')));
        if (touched) refresh(touched);
      }
      return response;
    });
    return () => axios.interceptors.response.eject(id);
  }, [refresh]);

  return counts;
}

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia(MOBILE).matches);
  useEffect(() => {
    const query = window.matchMedia(MOBILE);
    const update = () => setNarrow(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return narrow;
}

export default function Sidebar({ isDarkMode, onChangeMode, palette, onChangePalette, userName, onLogout }) {
  const { pathname } = useLocation();
  const narrow = useNarrow();
  const counts = useCounts();
  const recents = useRecents();
  const [folded, setFolded] = useState(() => localStorage.getItem('railCollapsed') === '1');
  const [coloursOpen, setColoursOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const popover = useRef(null);
  const trigger = useRef(null);
  const current = sectionFor(pathname);
  const width = folded ? NARROW : WIDE;

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--app-rail-w', narrow ? '0px' : `${width}px`);
    root.style.setProperty('--app-topbar-h', narrow ? `${TOPBAR}px` : '0px');
  }, [narrow, width]);

  useEffect(() => { setSheetOpen(false); setColoursOpen(false); }, [pathname]);

  useEffect(() => {
    if (!sheetOpen && !coloursOpen) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return;
      if (e.type === 'mousedown' && (sheetOpen || popover.current?.contains(e.target) || trigger.current?.contains(e.target))) return;
      setSheetOpen(false);
      setColoursOpen(false);
    };
    document.addEventListener('keydown', close);
    document.addEventListener('mousedown', close);
    if (sheetOpen) document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', close);
      document.removeEventListener('mousedown', close);
      document.body.style.overflow = '';
    };
  }, [sheetOpen, coloursOpen]);

  const fold = () => {
    localStorage.setItem('railCollapsed', folded ? '0' : '1');
    setFolded(!folded);
  };

  const appearance = <Appearance isDarkMode={isDarkMode} onChangeMode={onChangeMode} palette={palette} onChangePalette={onChangePalette} />;

  return (
    <>
      <TopBar>
        <Link to="/" aria-label="RIFIM, accueil"><RifimLogo size={38} /></Link>
        <nav aria-label="Rubriques">
          {SECTIONS.filter((s) => s.counts).map((s) => (
            <Link key={s.id} to={s.pages[0].to} aria-current={current === s ? 'true' : undefined}>{s.label}</Link>
          ))}
        </nav>
        <IconButton type="button" aria-label={sheetOpen ? 'Fermer le menu' : 'Tout le menu'} aria-expanded={sheetOpen} onClick={() => setSheetOpen((o) => !o)}>
          {sheetOpen ? <X /> : <Menu />}
        </IconButton>
      </TopBar>

      {narrow && sheetOpen && (
        <Sheet>
          {SECTIONS.map((section) => (
            <React.Fragment key={section.id}>
              {section.pages.length > 1 && <h2>{section.label}</h2>}
              {section.pages.map((page) => <NavLink key={page.to} to={page.to} end>{page.label}</NavLink>)}
            </React.Fragment>
          ))}
          <h2>Couleurs</h2>
          <div>{appearance}</div>
          <h2>{userName || 'Mon compte'}</h2>
          <button type="button" onClick={onLogout}>Se déconnecter</button>
        </Sheet>
      )}

      <Rail $folded={folded}>
        <Head $folded={folded}>
          <Brand to="/" $folded={folded} aria-label="RIFIM, accueil"><RifimLogo size={42} />{!folded && 'RIFIM'}</Brand>
          <IconButton type="button" onClick={fold} aria-label={folded ? 'Déplier le menu' : 'Replier le menu'} title={folded ? 'Déplier le menu' : 'Replier le menu'}>
            {folded ? <PanelLeftOpen /> : <PanelLeftClose />}
          </IconButton>
        </Head>

        <Nav aria-label="Menu principal">
          <Item to="/" $folded={folded} aria-current={pathname === '/' ? 'page' : undefined} title={folded ? 'Accueil' : undefined}>
            <House />{!folded && 'Accueil'}
          </Item>
          {SECTIONS.map((section) => {
            const Icon = section.icon;
            const active = current === section;
            return (
              <React.Fragment key={section.id}>
                <Item to={section.pages[0].to} $folded={folded} aria-current={active ? 'true' : undefined} aria-label={folded ? section.label : undefined} title={folded ? section.label : undefined}>
                  <Icon />{!folded && section.label}
                  {!folded && counts[section.id] > 0 && <small>{counts[section.id]}</small>}
                </Item>
                {active && !folded && section.pages.length > 1 && (
                  <Sub>{section.pages.map((page) => <NavLink key={page.to} to={page.to} end>{page.label}</NavLink>)}</Sub>
                )}
              </React.Fragment>
            );
          })}
        </Nav>

        {!folded && recents.length > 0 && (
          <Recents>
            <p>Ouverts récemment</p>
            {recents.map((r) => <Link key={r.to} to={r.to} title={r.label}>{r.label}</Link>)}
          </Recents>
        )}

        <Foot>
          <ItemButton ref={trigger} type="button" $folded={folded} aria-expanded={coloursOpen} aria-haspopup="dialog" aria-label="Couleurs" title={folded ? 'Couleurs' : undefined} onClick={() => setColoursOpen((o) => !o)}>
            <Palette />{!folded && 'Couleurs'}
          </ItemButton>
          <User $folded={folded}>
            {!folded && <span>{userName || 'Mon compte'}</span>}
            <IconButton type="button" onClick={onLogout} aria-label="Se déconnecter" title="Se déconnecter"><LogOut /></IconButton>
          </User>
        </Foot>
      </Rail>

      {coloursOpen && !narrow && (
        <Popover ref={popover} $left={width + 8} role="dialog" aria-label="Couleurs du site">{appearance}</Popover>
      )}
    </>
  );
}
