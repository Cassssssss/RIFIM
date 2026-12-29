// Une lettre n'est un raccourci que si elle n'est pas en train d'être écrite, et jamais avec Ctrl ou Cmd (copier, enregistrer…).
export const isShortcut = (event) => !event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat
  && !event.target.closest?.('input:not([type="range"]), textarea, select, [contenteditable="true"]');

export const PLANE_KEYS = { a: 'axial', c: 'coronal', s: 'sagittal' };
