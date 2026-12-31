import React, { useState, useRef } from 'react';
import styled, { useTheme } from 'styled-components';
import { control, dialog, field, overlay, primaryControl } from './shared/designSystem';
import { Editor } from '@tinymce/tinymce-react';
import axios from '../utils/axiosConfig';
import { ask } from './shared/Dialogs';

const Modal = styled.div`
  ${overlay}
  /* Sous les fenêtres de l'éditeur de texte (1300). */
  z-index: 1100;
`;

const ModalContent = styled.div`
  ${dialog}
  width: 1000px;
  input[type='text'] { ${field} }
`;

const ButtonContainer = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 1rem;
`;

const Button = styled.button`
  ${control}
  &.primary { ${primaryControl} }
`;

const LinkEditor = ({ onClose, onSave, elementId, questionnaireTitle, linkIndex, initialContent = '', initialTitle = '' }) => {
    const [content, setContent] = useState(initialContent);
    const [title, setTitle] = useState(initialTitle);
    const dark = useTheme().name === 'dark';
    const editorRef = useRef(null);
    const written = useRef(false);

    const close = async () => {
      if (written.current && !await ask({ title: 'Fermer sans enregistrer la fiche ?', text: 'Ce que tu as écrit sera perdu.', confirm: 'Fermer sans enregistrer', cancel: 'Continuer à écrire', danger: true })) return;
      onClose();
    };
  
    const handleSave = async () => {
      if (await onSave(elementId, content, linkIndex, title)) onClose();
    };

  const handleImageUpload = (blobInfo, progress) => new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('questionnaireTitle', questionnaireTitle);
    formData.append('image', blobInfo.blob(), blobInfo.filename());

    axios.post('/upload-image', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      },
      onUploadProgress: (progressEvent) => {
        progress(progressEvent.loaded / progressEvent.total * 100);
      }
    })
    .then(({ data }) => resolve(data.imageUrl))
    .catch((error) => {
      console.error("Erreur lors de l'envoi de l'image:", error);
      reject({ message: "L'image n'a pas pu être envoyée.", remove: true });
    });
  });

  return (
    <Modal onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <ModalContent>
        <h2 style={{ margin: '0 0 1rem', fontSize: '1.5rem' }}>Fiche</h2>
        {/* Ajout du champ titre */}
        <input
          type="text"
          value={title}
          onChange={(e) => { written.current = true; setTitle(e.target.value); }}
          placeholder="Titre de la fiche"
          style={{ marginBottom: '1rem' }}
        />
        <Editor
          key={dark ? 'dark' : 'light'}
          onInit={(evt, editor) => editorRef.current = editor}
          apiKey="q9documtjyjhlnuja8z0ggda10ikahcpntobydvkzka5d07p"
          value={content}
          init={{
            height: 500,
            menubar: true,
            language: 'fr_FR',
            skin: dark ? 'oxide-dark' : 'oxide',
            content_css: dark ? 'dark' : 'default',
            plugins: [
              'advlist', 'autolink', 'lists', 'link', 'image', 'charmap', 'preview',
              'anchor', 'searchreplace', 'visualblocks', 'code', 'fullscreen',
              'insertdatetime', 'media', 'table', 'code', 'help', 'wordcount'
            ],
            toolbar: 'undo redo | formatselect | ' +
              'bold italic backcolor | alignleft aligncenter ' +
              'alignright alignjustify | bullist numlist outdent indent | ' +
              'removeformat | help | image',
            content_style: 'body { font-family:Helvetica,Arial,sans-serif; font-size:14px }',
            images_upload_handler: handleImageUpload,
            image_advtab: true,
            automatic_uploads: true
          }}
          onDirty={() => { written.current = true; }}
          onEditorChange={(content) => setContent(content)}
        />
        <ButtonContainer>
          <Button className="primary" onClick={handleSave}>Enregistrer la fiche</Button>
          <Button onClick={close}>Annuler</Button>
        </ButtonContainer>
      </ModalContent>
    </Modal>
  );
};

export default LinkEditor;