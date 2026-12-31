import { pageLayout, pageTitle, richText } from './shared/designSystem';
import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import axios from '../utils/axiosConfig';
import cleanHtml from '../utils/cleanHtml';
import styled from 'styled-components';
import LoadingSpinner from './LoadingSpinner';
import ErrorMessage from './ErrorMessage';
import { ChevronLeft } from 'lucide-react';
import { Notice, TextLink } from './shared/Page';

const SheetContainer = styled.div`
  ${pageLayout}
`;

const SheetTitle = styled.h1`
  ${pageTitle}
  margin-bottom: 1.5rem;
`;

const Back = styled(TextLink)`
  margin: 0 0 0.5rem -0.6rem;
  @media print { display: none; }
`;

const SheetContent = styled.div`${richText}`;

const SheetViewer = () => {
  const { caseId } = useParams();
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    setSheet(null);
    setError('');
    axios.get(`/cases/${caseId}/sheet`)
      .then(({ data }) => { if (current) setSheet(data); })
      .catch((err) => {
        console.error('Erreur lors de la récupération de la fiche:', err);
        if (current) {
          setError(err.response?.status === 404
            ? "Cette fiche n'existe pas, ou son cas est privé."
            : 'Impossible de charger cette fiche. Recharge la page pour réessayer.');
        }
      });
    return () => { current = false; };
  }, [caseId]);

  return (
    <SheetContainer>
      <Back to={`/radiology-viewer/${caseId}`}><ChevronLeft aria-hidden="true" />Images du cas</Back>
      {error ? <ErrorMessage message={error} /> : !sheet ? <LoadingSpinner /> : (
        <>
          <SheetTitle>{sheet.title}</SheetTitle>
          {sheet.content?.trim()
            ? <SheetContent dangerouslySetInnerHTML={{ __html: cleanHtml(sheet.content) }} />
            : <Notice>Ce cas n'a pas encore de fiche.</Notice>}
        </>
      )}
    </SheetContainer>
  );
};

export default SheetViewer;
