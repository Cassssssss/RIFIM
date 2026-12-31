const express = require('express');
const router = express.Router();
const { randomUUID } = require('crypto');
const path = require('path');
const s3 = require('../src/utils/spacesConfig');
const authMiddleware = require('../middleware/authMiddleware');
const uploadOf = require('../middleware/upload');

const upload = uploadOf({ megabytes: 20 });

router.post('/upload-image', authMiddleware, upload.single('image'), async (req, res) => {
  if (!req.file) {
    return res.status(400).send('Aucun fichier n\'a été téléchargé.');
  }

  const folderName = String(req.body.questionnaireTitle || 'default');
  // Conserve les majuscules et remplace les caractères non alphanumériques par des underscores
  const sanitizedFolderName = folderName.replace(/[^a-zA-Z0-9]/g, '_');
  const extension = path.extname(req.file.originalname).replace(/[^.a-zA-Z0-9]/g, '');

  const params = {
    Bucket: process.env.DO_SPACES_BUCKET,
    Key: `${sanitizedFolderName}/${Date.now()}-${randomUUID()}${extension}`,
    Body: req.file.buffer,
    ACL: 'public-read',
    ContentType: req.file.mimetype,
  };

  try {
    const result = await s3.upload(params).promise();
    res.json({ imageUrl: result.Location });
  } catch (error) {
    console.error('Erreur lors du téléchargement vers DigitalOcean Spaces:', error);
    res.status(500).send('Erreur lors du téléchargement de l\'image');
  }
});

// Anciennes adresses d'images de questionnaires. Un seul niveau de dossier : les fichiers des cas
// (« rifim/<cas>/… », dont les densités privées) ne passent jamais par ici.
router.get('/:folderName/:fileName', (req, res) => {
  const { folderName, fileName } = req.params;
  if (!/^[a-zA-Z0-9_]+$/.test(folderName) || fileName.includes('/')) {
    return res.status(404).send('Image non trouvée');
  }

  s3.getObject({ Bucket: process.env.DO_SPACES_BUCKET, Key: `${folderName}/${fileName}` }, (err, data) => {
    if (err) {
      return res.status(404).send('Image non trouvée');
    }
    res.setHeader('Content-Type', data.ContentType);
    res.send(data.Body);
  });
});

module.exports = { router };
