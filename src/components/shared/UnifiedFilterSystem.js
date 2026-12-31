// Filtres d'une liste. Un choix exclusif devient une barre de boutons ; un
// choix multiple, un bouton qui ouvre la liste des valeurs à cocher.
import React from 'react';
import styled from 'styled-components';
import { ChevronDown } from 'lucide-react';
import { Button, MenuBox, MenuPanel, Segmented, TextButton, usePopover } from './Page';

const Line = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
`;

const Trigger = styled(Button)`
  max-width: 260px;
  ${({ $on, theme }) => $on && `&&, &&:hover { background: ${theme.selected}; color: ${theme.primary}; font-weight: 600; }`}
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  svg { width: 15px; height: 15px; opacity: 0.7; }
`;

const Check = styled.label`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-height: 38px;
  padding: 0.35rem 0.75rem;
  border-radius: ${({ theme }) => theme.radii.sm};
  cursor: pointer;
  overflow-wrap: anywhere;
  &:hover { background: ${({ theme }) => theme.hover}; }
  input { flex: none; width: 17px; height: 17px; margin: 0; }
`;

function FilterMenu({ filter, onToggle }) {
  const { open, setOpen, box } = usePopover();
  const { title, options, selectedValues } = filter;
  const count = selectedValues.length;
  return (
    <MenuBox ref={box}>
      <Trigger $on={count > 0} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{count ? `${title} : ${selectedValues.join(', ')}` : title}</span><ChevronDown />
      </Trigger>
      {open && (
        <MenuPanel role="group" aria-label={title}>
          {options.map((option) => (
            <Check key={option}>
              <input type="checkbox" checked={selectedValues.includes(option)} onChange={() => onToggle(option)} />
              {option}
            </Check>
          ))}
        </MenuPanel>
      )}
    </MenuBox>
  );
}

/**
 * filters : [{ key, title, options, selectedValues, onChange }]
 *   `single: true` pour un choix exclusif (affichage), jamais « effacé ».
 *   `inline: true` pour un choix multiple court, affiché en barre avec « Tous » ;
 *   `renderOption` et `hintOf` donnent alors son dessin et son nom complet.
 */
function UnifiedFilterSystem({ filters = [], className }) {
  const active = filters.filter((f) => !f.single && f.selectedValues.length > 0);
  const toggle = (filter, option) => filter.onChange(
    filter.selectedValues.includes(option)
      ? filter.selectedValues.filter((v) => v !== option)
      : [...filter.selectedValues, option]
  );
  return (
    <Line className={`filter-section ${className || ''}`}>
      {filters.map((filter) => {
        if (filter.single) {
          return <Segmented key={filter.key} label={filter.title} value={filter.selectedValues[0]} onChange={(v) => filter.onChange([v])} options={filter.options.map((o) => ({ value: o, label: o }))} />;
        }
        if (filter.inline) {
          return (
            <Segmented
              key={filter.key}
              label={filter.title}
              value={filter.selectedValues.length ? filter.selectedValues : ['']}
              onChange={(v) => (v ? toggle(filter, v) : filter.onChange([]))}
              options={[{ value: '', label: filter.allLabel || 'Tous' }, ...filter.options.map((o) => ({ value: o, label: filter.renderOption ? filter.renderOption(o) : o, hint: filter.hintOf?.(o) }))]}
            />
          );
        }
        return <FilterMenu key={filter.key} filter={filter} onToggle={(option) => toggle(filter, option)} />;
      })}
      {active.length > 0 && <TextButton onClick={() => active.forEach((f) => f.onChange([]))}>Effacer</TextButton>}
    </Line>
  );
}

export default UnifiedFilterSystem;
