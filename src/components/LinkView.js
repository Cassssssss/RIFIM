import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import axios from '../utils/axiosConfig';
import cleanHtml from '../utils/cleanHtml';
import styled from 'styled-components';
import LoadingSpinner from './LoadingSpinner';
import ErrorMessage from './ErrorMessage';
import { pageLayout, pageTitle, richText } from './shared/designSystem';

const ViewerContainer = styled.div`
  ${pageLayout}
`;

const Content = styled.div`${richText}`;

const Title = styled.h1`
  ${pageTitle}
  margin-bottom: 1.5rem;
`;

// Une fiche liée à une question ou à une réponse d'un questionnaire.
const LinkView = () => {
  const { questionnaireId, elementId, linkIndex } = useParams();
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    setSheet(null);
    setError('');
    axios.get(`/questionnaires/${questionnaireId}/links/${elementId}`)
      .then(({ data }) => {
        if (!current) return;
        if (data[linkIndex]) setSheet(data[linkIndex]);
        else setError('Cette fiche a été supprimée.');
      })
      .catch((err) => {
        console.error('Erreur lors du chargement de la fiche:', err);
        if (current) {
          setError(err.response?.status === 404
            ? "Cette fiche n'existe pas, ou son questionnaire est privé."
            : 'Impossible de charger cette fiche. Recharge la page pour réessayer.');
        }
      });
    return () => { current = false; };
  }, [questionnaireId, elementId, linkIndex]);

  if (error) return <ErrorMessage message={error} />;
  if (!sheet) return <LoadingSpinner />;

  return (
    <ViewerContainer>
      <Title>{sheet.title || 'Fiche'}</Title>
      <Content dangerouslySetInnerHTML={{ __html: cleanHtml(sheet.content) }} />
    </ViewerContainer>
  );
};

export default LinkView;
