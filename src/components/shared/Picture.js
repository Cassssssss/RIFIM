import React, { useState } from 'react';

// Une image, ou à sa place un mot qui dit pourquoi on ne voit rien.
export default function Picture({ src, alt = '', className, empty = 'Sans image', ...rest }) {
  const [failed, setFailed] = useState('');
  if (!src || failed === src) return <span className={`${className || ''} missing`}>{src ? 'Image indisponible' : empty}</span>;
  return <img src={src} alt={alt} className={className} onError={() => setFailed(src)} {...rest} />;
}
