import React from 'react';
import styled, { keyframes } from 'styled-components';

// N'apparaît qu'après un court délai : une page rapide ne clignote pas.
const appear = keyframes`from { visibility: hidden; } to { visibility: visible; }`;

const Loading = styled.p`
  margin: 0;
  padding: 1.25rem 0;
  color: ${({ theme }) => theme.textSecondary};
  animation: ${appear} 0.25s step-end both;
`;

const LoadingSpinner = ({ children = 'Chargement…' }) => <Loading role="status">{children}</Loading>;

export default LoadingSpinner;
