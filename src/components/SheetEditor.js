import { field, pageHeading, pageLayout, pageTitle, primaryControl } from './shared/designSystem';
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from '../utils/axiosConfig';
import useUnsaved from '../utils/unsaved';
import { say } from './shared/Dialogs';
import ErrorMessage from './ErrorMessage';
import styled, { useTheme } from 'styled-components';
import { Editor } from '@tinymce/tinymce-react';

const EditorContainer = styled.div`
  ${pageLayout}
`;

const Head = styled.header`
  ${pageHeading}
  h1 { ${pageTitle} margin-right: auto; }
`;

const TitleInput = styled.input`
  ${field}
  margin-bottom: 1rem;
  min-height: 50px;
  font-size: 1.1875rem;
  font-weight: 600;
`;

const Button = styled.button`
  ${primaryControl}
`;

const SheetEditor = () => {
  const { caseId } = useParams();
  const [content, setContent] = useState('');
  const [title, setTitle] = useState('');
  const editorRef = useRef(null);
  const [written, setWritten] = useState(false);
  const [missing, setMissing] = useState(false);
  const leaveFreely = useUnsaved(written);
  const navigate = useNavigate();
  const dark = useTheme().name === 'dark';

  useEffect(() => {
    const fetchSheet = async () => {
      try {
        const response = await axios.get(`/cases/${caseId}/sheet`);
        if (response.data && response.data.content) {
          setContent(response.data.content);
        }
        if (response.data && response.data.title) {
          setTitle(response.data.title);
        }
      } catch (error) {
        console.error('Erreur lors de la récupération de la fiche:', error);
        setMissing(true); // une page vide, enregistrée, effacerait la fiche
      }
    };

    fetchSheet();
  }, [caseId]);

  const handleEditorChange = (content, editor) => {
    setContent(content);
  };

  const handleTitleChange = (e) => {
    setWritten(true);
    setTitle(e.target.value);
  };

  const handleSave = async () => {
    try {
      await axios.post(`/cases/${caseId}/sheet`, { title, content });
      say('Fiche enregistrée.');
      leaveFreely();
      if (window.history.state?.idx > 0) navigate(-1); // d'où l'on venait : « Mes cas » ou « Importer et gérer »
      else navigate('/cases-list');
    } catch (error) {
      console.error('Erreur lors de la sauvegarde de la fiche:', error);
      if (![401, 500].includes(error.response?.status)) say(error.response?.data?.message || "La fiche n'a pas pu être enregistrée.", { error: true });
    }
  };

  const handleImageUpload = (blobInfo, progress) => new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('file', blobInfo.blob(), blobInfo.filename());

    axios.post(`/cases/${caseId}/sheet-images`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      },
      onUploadProgress: (progressEvent) => {
        progress(progressEvent.loaded / progressEvent.total * 100);
      }
    })
    .then(response => {
      if (response.data && response.data.location) {
        console.log('Image uploadée:', response.data.location);
        resolve(response.data.location);
      } else {
        reject('URL invalide reçue du serveur');
      }
    })
    .catch(error => {
      console.error('Erreur upload:', error);
      reject(`Erreur d'upload: ${error.message}`);
    });
  });

  if (missing) return <ErrorMessage message="Impossible d'ouvrir cette fiche. Le cas a peut-être été supprimé, ou il n'est pas à toi." />;

  return (
    <EditorContainer>
      <Head>
        <h1>Fiche du cas</h1>
        <Button type="button" onClick={handleSave}>Enregistrer la fiche</Button>
      </Head>
      <TitleInput
        aria-label="Titre du cas"
        type="text" 
        value={title} 
        onChange={handleTitleChange} 
        placeholder="Titre du cas"
      />
      <Editor
        key={dark ? 'dark' : 'light'}
        onInit={(evt, editor) => editorRef.current = editor}
        apiKey="q9documtjyjhlnuja8z0ggda10ikahcpntobydvkzka5d07p"
        value={content}
        init={{
          height: Math.max(500, window.innerHeight - 220),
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
        onDirty={() => setWritten(true)}
        onEditorChange={handleEditorChange}
      />
    </EditorContainer>
  );
};

export default SheetEditor;