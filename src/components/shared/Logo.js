import React from 'react';
import styled from 'styled-components';

const LogoImage = styled.img`
  display: block;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  flex: 0 0 auto;
  object-fit: contain;

  html[data-theme='dark'] & { filter: brightness(0) invert(1); }
`;

// Le mot « RIFIM » écrit à côté donne le nom : l'image reste décorative.
const RifimLogo = ({ size = 40 }) => (
  <LogoImage
    src={`${process.env.PUBLIC_URL}/brand/rifim-hand.png`}
    $size={size}
    width={size}
    height={size}
    alt=""
    aria-hidden="true"
    draggable="false"
  />
);

export default RifimLogo;
