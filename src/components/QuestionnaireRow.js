import React from 'react';
import styled from 'styled-components';
import { Actions, ButtonLink, Meta, Row, RowTitle, formatDate, plural } from './shared/Page';

const Line = styled(Row)`
  display: flex;
  align-items: center;
  gap: 0.5rem 1.25rem;
  > div:first-child { flex: 1; min-width: 0; }
  @media (max-width: 700px) { flex-direction: column; align-items: stretch; }
`;

const Below = styled(Actions)`
  margin-top: 0.1rem;
`;

// Un questionnaire dans une liste : titre et renseignements, puis ses actions.
export default function QuestionnaireRow({ questionnaire: q, details = [], tags, below, children }) {
  const count = q.questions ? q.questions.length : 0;
  return (
    <Line>
      <div>
        <RowTitle to={`/use/${q._id}`}>{q.title}</RowTitle>
        <Meta items={[!tags && (q.tags || []).join(', '), count > 0 && plural(count, 'question'), ...details, `Modifié le ${formatDate(q.updatedAt || q.createdAt)}`]} />
        {tags}
        {below && <Below>{below}</Below>}
      </div>
      <Actions>
        <ButtonLink to={`/use/${q._id}`}>Remplir</ButtonLink>
        {children}
      </Actions>
    </Line>
  );
}
