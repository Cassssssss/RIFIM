import React, { useMemo, useState } from 'react';
import UnifiedFilterSystem from './shared/UnifiedFilterSystem';
import { LOCATIONS, MODALITIES, SPECIALTIES, matches } from '../utils/tagFilters';

// Recherche et filtres communs aux trois listes de questionnaires.
export function useQuestionnaireFilters(questionnaires) {
  const [search, setSearch] = useState('');
  const [modality, setModality] = useState([]);
  const [specialty, setSpecialty] = useState([]);
  const [location, setLocation] = useState([]);

  const filtered = useMemo(
    () => questionnaires.filter((q) => matches(q, search, [...modality, ...specialty, ...location])),
    [questionnaires, search, modality, specialty, location]
  );

  return {
    filtered,
    isFiltering: Boolean(search.trim() || modality.length || specialty.length || location.length),
    search, setSearch,
    filters: [
      { key: 'modality', title: 'Modalité', options: MODALITIES, selectedValues: modality, onChange: setModality },
      { key: 'specialty', title: 'Spécialité', options: SPECIALTIES, selectedValues: specialty, onChange: setSpecialty },
      { key: 'location', title: 'Localisation', options: LOCATIONS, selectedValues: location, onChange: setLocation },
    ],
  };
}

export default function QuestionnaireFilters({ state }) {
  return <UnifiedFilterSystem filters={state.filters} />;
}
