// Clair ou sombre, et choix de la palette. Même contenu dans le menu latéral
// (fenêtre flottante) et dans le menu mobile.
import React from 'react';
import styled from 'styled-components';
import { PALETTES, themeFor } from '../theme';
import { segmented } from './shared/designSystem';

const Modes = styled.div`
  ${segmented}
  display: flex;
  button { flex: 1; }
`;

const List = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  margin-top: 12px;
`;

const Option = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 6px 10px 6px 7px;
  border: 0;
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme, $on }) => ($on ? theme.selected : 'none')};
  color: ${({ theme }) => theme.text};
  font-size: 0.9375rem;
  font-weight: ${({ $on }) => ($on ? 600 : 450)};
  text-align: left;
  &:hover { background: ${({ theme, $on }) => ($on ? theme.selected : theme.hover)}; }
`;

// Une miniature du site : le menu, la feuille, le bouton.
const Mini = styled.span`
  position: relative;
  flex: none;
  width: 42px;
  height: 30px;
  overflow: hidden;
  border-radius: 7px;
  background: ${({ $c }) => $c.nav};
  box-shadow: inset 0 0 0 1px ${({ theme }) => theme.border};
  &::before { content: ''; position: absolute; left: 4px; top: 6px; width: 9px; height: 5px; border-radius: 2px; background: ${({ $c }) => $c.navActive}; }
  &::after { content: ''; position: absolute; inset: 3px 3px 3px 16px; border-radius: 4px; background: linear-gradient(${({ $c }) => $c.action}, ${({ $c }) => $c.action}) right 3px bottom 3px / 9px 5px no-repeat ${({ $c }) => $c.background}; }
`;

export default function Appearance({ isDarkMode, onChangeMode, palette, onChangePalette }) {
  return (
    <>
      <Modes role="group" aria-label="Luminosité">
        <button type="button" aria-pressed={!isDarkMode} onClick={() => onChangeMode(false)}>Clair</button>
        <button type="button" aria-pressed={isDarkMode} onClick={() => onChangeMode(true)}>Sombre</button>
      </Modes>
      <List role="group" aria-label="Couleurs">
        {PALETTES.map((p) => (
          <Option key={p.id} type="button" $on={p.id === palette} aria-pressed={p.id === palette} onClick={() => onChangePalette(p.id)}>
            <Mini $c={themeFor(p.id, isDarkMode)} />
            {p.name}
          </Option>
        ))}
      </List>
    </>
  );
}
