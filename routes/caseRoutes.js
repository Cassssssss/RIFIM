const express = require('express');
const router = express.Router();
const Case = require('../models/Case');
const CaseRating = require('../models/CaseRating'); // NOUVEAU : Import du modèle de notation
const CaseAttempt = require('../models/CaseAttempt');
const numberCases = require('../services/caseNumbers');
const authMiddleware = require('../middleware/authMiddleware');
const asText = require('../middleware/asText');
const uploadOf = require('../middleware/upload');
const path = require('path');
const { randomUUID } = require('crypto');
const { Types } = require('mongoose');
const s3 = require('../src/utils/spacesConfig');

// Configuration de Multer pour l'upload de fichiers
const upload = uploadOf({ megabytes: 60, except: ['densities'] });

// Ce qu'une personne peut écrire elle-même dans son cas. Les images passent par leurs propres routes :
// sinon un cas pourrait désigner celles de quelqu'un d'autre, et les lire ou les effacer.
const writable = (body) => Object.fromEntries(
  ['title', 'difficulty', 'answer', 'clinicalInfo', 'tags', 'public', 'sheet']
    .filter((key) => body?.[key] !== undefined).map((key) => [key, body[key]])
);

// Appliquer le middleware d'authentification à toutes les routes
router.use(authMiddleware);

// Dossier de stockage propre au cas : le titre ne suffit pas, plusieurs cas peuvent avoir le même
const caseFolder = (caseDoc) => `rifim/${caseDoc._id}`;

// Nom unique : un second envoi de "1.jpg" ne doit pas écraser le premier, qu'une copie peut encore utiliser.
// L'identifiant va avant l'extension, car CaseImporter reconnaît ses fichiers au début de leur nom.
const uniqueFileName = (file) => {
  const { name, ext } = path.parse(file.originalname);
  return `${name}.${randomUUID()}${ext}`;
};

// Clé Spaces d'une image à partir de son URL (enregistrée avec ou sans "https://" selon la configuration)
const keyFromUrl = (url) => (typeof url === 'string' && url.match(/(?:^|\/)(rifim\/.+)$/)?.[1]) || null;

// Une coupe DICOM a deux fichiers voisins : « nom.density.<id>.jpg » (l'image) et « nom.density.<id>.bin » (ses densités).
// Seule l'image est notée dans le cas : ses densités la suivent quand elle est déplacée, copiée ou supprimée.
const densityKey = (imageKey) => (
  /\.density(-ct)?\.[^./]+\.jpg$/.test(imageKey || '') ? imageKey.replace(/\.jpg$/, '.bin') : null
);

// Toutes les URL d'images référencées par un cas (objet simple, pas un document Mongoose)
const referencedUrls = ({ images, mainImage, folderMainImages }) => [
  ...Object.values(images || {}).flat(),
  mainImage,
  ...Object.values(folderMainImages || {})
];

// Supprime de Spaces les fichiers qu'aucun cas ne référence plus.
// À appeler une fois la base à jour : les copies et les anciens cas de même titre partagent des fichiers.
const deleteUnreferencedFiles = async (urls) => {
  try {
    const keys = new Set(urls.map(keyFromUrl).filter(Boolean));
    if (keys.size === 0) return;

    for await (const otherCase of Case.find({}, 'images mainImage folderMainImages').lean().cursor()) {
      referencedUrls(otherCase).forEach(url => keys.delete(keyFromUrl(url)));
    }

    // Spaces accepte au maximum 1000 fichiers par appel
    const objects = [...keys].flatMap(key => [key, densityKey(key)]).filter(Boolean).map(Key => ({ Key }));
    for (let i = 0; i < objects.length; i += 1000) {
      await s3.deleteObjects({
        Bucket: process.env.DO_SPACES_BUCKET,
        Delete: { Objects: objects.slice(i, i + 1000) }
      }).promise();
    }
    console.log('Fichiers supprimés de Spaces:', objects.length);
  } catch (spaceError) {
    console.error('Erreur lors de la suppression des images dans Spaces:', spaceError);
  }
};

// Tous les cas d'une liste d'un coup, sans leurs images ni leur fiche : la recherche et les filtres portent
// alors sur l'ensemble, pas seulement sur la page affichée.
const lightList = async (query, userId, { withAnswers }) => {
  await numberCases();
  const cases = await Case.aggregate([
    { $match: query },
    { $sort: { createdAt: -1, _id: -1 } },
    { $project: {
      number: 1, title: 1, user: 1, difficulty: 1, tags: 1, public: 1, mainImage: 1, folderMainImages: 1,
      folders: { $slice: [{ $ifNull: ['$folders', []] }, 1] }, views: 1, copies: 1, averageRating: 1, ratingsCount: 1, createdAt: 1, updatedAt: 1,
      ...(withAnswers && { answer: 1, clinicalInfo: 1, hasSheet: { $gt: [{ $strLenBytes: { $ifNull: ['$sheet', ''] } }, 0] } }),
    } },
  ]);
  const attempts = await CaseAttempt.find({ user: userId }, 'case result').lean();
  const results = new Map(attempts.map((attempt) => [String(attempt.case), attempt.result]));
  return cases.map((item) => ({ ...item, attempt: results.get(String(item._id)) || null }));
};

const everything = (cases) => ({ cases, currentPage: 1, totalPages: 1, totalCases: cases.length });

// ==================== ROUTES SPÉCIFIQUES EN PREMIER ====================
// Ces routes doivent être AVANT /:id pour éviter les conflits

// GET /my - DOIT ÊTRE AVANT /:id
router.get('/my', async (req, res) => {
  console.log("Route /my appelée pour récupérer les cas de l'utilisateur:", req.userId);
  try {
    if (req.query.light) {
      return res.json(everything(await lightList({ user: new Types.ObjectId(req.userId) }, req.userId, { withAnswers: true })));
    }
    await numberCases();

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    const skip = (page - 1) * limit;

    // Paramètres de recherche et filtrage
    const searchTerm = asText(req.query.search);
    const modality = req.query.modality ? req.query.modality.split(',') : [];
    const specialty = req.query.specialty ? req.query.specialty.split(',') : [];
    const location = req.query.location ? req.query.location.split(',') : [];

    // Construction de la requête de recherche
    let searchQuery = { user: req.userId };

    if (searchTerm) {
      searchQuery.$or = [
        { title: { $regex: searchTerm, $options: 'i' } },
        { answer: { $regex: searchTerm, $options: 'i' } },
        { tags: { $in: [new RegExp(searchTerm, 'i')] } }
      ];
    }

    if (modality.length > 0) {
      searchQuery.modality = { $in: modality };
    }

    if (specialty.length > 0) {
      searchQuery.specialty = { $in: specialty };
    }

    if (location.length > 0) {
      searchQuery.location = { $in: location };
    }

    const totalCases = await Case.countDocuments(searchQuery);
    const cases = await Case.find(searchQuery)
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      cases,
      currentPage: page,
      totalPages: Math.ceil(totalCases / limit),
      totalCases
    });
  } catch (error) {
    console.error('Erreur lors de la récupération des cas de l\'utilisateur:', error);
    res.status(500).json({ message: error.message });
  }
});

// GET /public - DOIT ÊTRE AVANT /:id
router.get('/public', async (req, res) => {
  console.log("Route /public des cas appelée");
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    const skip = (page - 1) * limit;

    // Récupérer les cas publics avec pagination, ou tous d'un coup dans leur version légère
    const cases = req.query.light
      ? await Case.populate(await lightList({ public: true }, req.userId, { withAnswers: false }), { path: 'user', select: 'username' })
      : await Case.find({ public: true })
        .populate('user', 'username')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

    const totalCases = await Case.countDocuments({ public: true });
    const totalPages = req.query.light ? 1 : Math.ceil(totalCases / limit);

    // Si l'utilisateur est connecté, récupérer ses notes
    let userRatings = {};
    if (req.userId) {
      const userRatingDocs = await CaseRating.find({ 
        user: req.userId,
        case: { $in: cases.map(c => c._id) }
      });
      
      userRatings = userRatingDocs.reduce((acc, rating) => {
        acc[rating.case.toString()] = rating.rating;
        return acc;
      }, {});
    }

    // Ajouter les notes utilisateur aux cas
    const casesWithRatings = cases.map(caseDoc => ({
      ...caseDoc,
      averageRating: caseDoc.averageRating || 0,
      ratingsCount: caseDoc.ratingsCount || 0,
      userRating: userRatings[caseDoc._id.toString()] || null,
      views: caseDoc.views || 0,
      copies: caseDoc.copies || 0
    }));

    res.json({
      cases: casesWithRatings,
      currentPage: page,
      totalPages: totalPages,
      totalCases
    });
  } catch (error) {
    console.error("Erreur lors de la récupération des cas publics:", error);
    res.status(500).json({ message: error.message });
  }
});

// ==================== ROUTES DE NOTATION POUR LES CAS ====================

// POST /:id/rate - DOIT ÊTRE AVANT /:id
router.post('/:id/rate', async (req, res) => {
  try {
    const { rating, comment } = req.body;
    const caseId = req.params.id;
    const userId = req.userId;

    // Validation des données
    if (rating === undefined || rating === null || rating < 0 || rating > 10) {
      return res.status(400).json({ 
        message: 'La note doit être comprise entre 0 et 10' 
      });
    }

    // Vérifier que le cas existe et est public
    const caseDoc = await Case.findById(caseId);
    if (!caseDoc) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    if (!caseDoc.public) {
      return res.status(403).json({ message: 'Seuls les cas publics peuvent être notés' });
    }

    // Empêcher l'auto-notation
    if (caseDoc.user.toString() === userId) {
      return res.status(403).json({ message: 'Tu ne peux pas noter ton propre cas' });
    }

    // Vérifier si l'utilisateur a déjà noté ce cas
    let existingRating = await CaseRating.findOne({ 
      case: caseId, 
      user: userId 
    });

    if (existingRating) {
      // Mettre à jour la note existante
      existingRating.rating = rating;
      existingRating.comment = comment || '';
      existingRating.updatedAt = new Date();
      await existingRating.save();
    } else {
      // Créer une nouvelle note
      existingRating = new CaseRating({
        case: caseId,
        user: userId,
        rating: rating,
        comment: comment || '',
        createdAt: new Date(),
        updatedAt: new Date()
      });
      await existingRating.save();
    }

    // Recalculer la note moyenne et le nombre de notes
    const allRatings = await CaseRating.find({ case: caseId });
    const averageRating = allRatings.reduce((sum, r) => sum + r.rating, 0) / allRatings.length;
    const ratingsCount = allRatings.length;

    // Mettre à jour le cas avec les nouvelles statistiques
    await Case.findByIdAndUpdate(caseId, {
      averageRating: averageRating,
      ratingsCount: ratingsCount
    });

    res.json({
      averageRating: averageRating,
      ratingsCount: ratingsCount,
      userRating: rating,
      message: 'Note enregistrée avec succès'
    });

  } catch (error) {
    console.error('Erreur lors de la notation du cas:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la notation' });
  }
});

// DELETE /:id/rate - DOIT ÊTRE AVANT /:id
router.delete('/:id/rate', async (req, res) => {
  try {
    const caseId = req.params.id;
    const userId = req.userId;

    // Supprimer la note de l'utilisateur
    const deletedRating = await CaseRating.findOneAndDelete({ 
      case: caseId, 
      user: userId 
    });

    if (!deletedRating) {
      return res.status(404).json({ message: 'Aucune note trouvée pour ce cas' });
    }

    // Recalculer la note moyenne et le nombre de notes
    const allRatings = await CaseRating.find({ case: caseId });
    const averageRating = allRatings.length > 0 
      ? allRatings.reduce((sum, r) => sum + r.rating, 0) / allRatings.length 
      : 0;
    const ratingsCount = allRatings.length;

    // Mettre à jour le cas avec les nouvelles statistiques
    await Case.findByIdAndUpdate(caseId, {
      averageRating: averageRating,
      ratingsCount: ratingsCount
    });

    res.json({
      averageRating: averageRating,
      ratingsCount: ratingsCount,
      userRating: null,
      message: 'Note supprimée avec succès'
    });

  } catch (error) {
    console.error('Erreur lors de la suppression de la note:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la suppression' });
  }
});

// POST /:id/copy - DOIT ÊTRE AVANT /:id
router.post('/:id/copy', async (req, res) => {
  try {
    const caseId = req.params.id;
    const userId = req.userId;

    // Vérifier que le cas existe et est public
    const originalCase = await Case.findById(caseId);
    if (!originalCase) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    if (!originalCase.public) {
      return res.status(403).json({ message: 'Seuls les cas publics peuvent être copiés' });
    }

    // Créer une copie du cas pour l'utilisateur
    const newCase = new Case({
      ...originalCase.toObject(),
      _id: undefined,
      number: undefined, // la copie reçoit son propre numéro
      title: `${originalCase.title} (copie)`,
      user: userId,
      public: false, // La copie est privée par défaut
      averageRating: 0, // Réinitialiser les notes
      ratingsCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    });

    await newCase.save();
    await numberCases({ fresh: true });

    // Incrémenter le compteur de copies du cas original
    await Case.findByIdAndUpdate(caseId, {
      $inc: { copies: 1 }
    });

    res.json({
      message: 'Cas copié avec succès',
      case: newCase
    });

  } catch (error) {
    console.error('Erreur lors de la copie du cas:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la copie' });
  }
});

// PUT /:id/attempt - « Trouvé » ou « à revoir », avec ce que la personne avait répondu. Sans résultat, on efface.
router.put('/:id/attempt', async (req, res) => {
  try {
    const { answer, result } = req.body || {};
    if (result !== null && !['found', 'review'].includes(result)) {
      return res.status(400).json({ message: 'Résultat inconnu' });
    }
    const readable = await Case.exists({ _id: req.params.id, $or: [{ user: req.userId }, { public: true }] });
    if (!readable) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    const mine = { user: req.userId, case: req.params.id };
    if (!result) {
      await CaseAttempt.deleteOne(mine);
      return res.json({ attempt: null });
    }
    const attempt = await CaseAttempt.findOneAndUpdate(
      mine,
      { $set: { result, answer: typeof answer === 'string' ? answer.slice(0, 2000) : '' } },
      { new: true, upsert: true, runValidators: true }
    ).lean();
    res.json({ attempt: { result: attempt.result, answer: attempt.answer, updatedAt: attempt.updatedAt } });
  } catch (error) {
    console.error('Erreur lors de l\'enregistrement du résultat:', error);
    res.status(error.name === 'CastError' ? 404 : 500).json({ message: 'Le résultat n\'a pas pu être enregistré.' });
  }
});

// PATCH /:id/togglePublic - DOIT ÊTRE AVANT /:id
router.patch('/:id/togglePublic', async (req, res) => {
  console.log("Route /togglePublic appelée pour le cas:", req.params.id);
  try {
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    caseDoc.public = !caseDoc.public;
    await caseDoc.save();
    res.json(caseDoc);
  } catch (error) {
    console.error('Erreur lors du basculement de la visibilité:', error);
    res.status(500).json({ message: error.message });
  }
});

// PATCH /:id/tags - DOIT ÊTRE AVANT /:id
router.patch('/:id/tags', async (req, res) => {
  console.log('Tentative de mise à jour des tags:', req.params.id, req.body);
  try {
    const { tagToAdd, tagToRemove } = req.body;
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    
    if (!caseDoc) {
      console.log('Cas non trouvé pour la mise à jour des tags:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    if (tagToAdd && !caseDoc.tags.includes(tagToAdd)) {
      caseDoc.tags.push(tagToAdd);
      console.log('Tag ajouté:', tagToAdd);
    }

    if (tagToRemove) {
      caseDoc.tags = caseDoc.tags.filter(tag => tag !== tagToRemove);
      console.log('Tag supprimé:', tagToRemove);
    }

    await caseDoc.save();
    console.log('Tags mis à jour avec succès');
    res.json(caseDoc);
  } catch (error) {
    console.error('Erreur lors de la mise à jour des tags:', error);
    res.status(500).json({ message: error.message });
  }
});

// POST /:id/tags - DOIT ÊTRE AVANT /:id
router.post('/:id/tags', async (req, res) => {
  try {
    const { tag } = req.body;
    if (!tag || !tag.trim()) {
      return res.status(400).json({ message: 'Tag manquant' });
    }

    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    if (!caseDoc.tags) {
      caseDoc.tags = [];
    }

    const trimmedTag = tag.trim();
    if (!caseDoc.tags.includes(trimmedTag)) {
      caseDoc.tags.push(trimmedTag);
      await caseDoc.save();
    }

    res.json(caseDoc);
  } catch (error) {
    console.error('Erreur lors de l\'ajout du tag:', error);
    res.status(500).json({ message: error.message });
  }
});

// DELETE /:id/tags/:tag - DOIT ÊTRE AVANT /:id
router.delete('/:id/tags/:tag', async (req, res) => {
  try {
    const tagToRemove = decodeURIComponent(req.params.tag);
    
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    if (caseDoc.tags) {
      caseDoc.tags = caseDoc.tags.filter(tag => tag !== tagToRemove);
      await caseDoc.save();
    }

    res.json(caseDoc);
  } catch (error) {
    console.error('Erreur lors de la suppression du tag:', error);
    res.status(500).json({ message: error.message });
  }
});

// POST /:id/folders - DOIT ÊTRE AVANT /:id
router.post('/:id/folders', async (req, res) => {
  console.log('Tentative d\'ajout d\'un nouveau dossier:', req.body);
  try {
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      console.log('Cas non trouvé pour l\'ajout du dossier:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    const folderName = req.body.folderName;
    if (!caseDoc.folders.includes(folderName)) {
      caseDoc.folders.push(folderName);
      caseDoc.images[folderName] = [];
    }

    const updatedCase = await caseDoc.save();
    console.log('Dossier ajouté avec succès:', folderName);
    res.json(updatedCase);
  } catch (error) {
    console.error('Erreur lors de l\'ajout du dossier:', error);
    res.status(400).json({ message: error.message });
  }
});

// POST /:id/images - DOIT ÊTRE AVANT /:id
router.post('/:id/images', upload.fields([{ name: 'images' }, { name: 'densities' }]), async (req, res) => {
  console.log('Tentative d\'ajout d\'images:', req.params.id, req.body.folder);
  try {
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      console.log('Cas non trouvé pour l\'ajout d\'images:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    const { folder } = req.body;
    const densities = new Map((req.files.densities || []).map(file => [path.parse(file.originalname).name, file]));
    const sentKeys = [];
    const uploadPromises = (req.files.images || []).map(async file => {
      const params = {
        Bucket: process.env.DO_SPACES_BUCKET,
        Key: `${caseFolder(caseDoc)}/${folder}/${uniqueFileName(file)}`,
        Body: file.buffer,
        ACL: 'public-read'
      };
      // Les densités restent privées : elles ne sont lues que par GET /:id/pixels, qui vérifie l'accès au cas.
      const density = densities.get(path.parse(file.originalname).name);
      const Key = densityKey(params.Key);
      sentKeys.push(params.Key);
      if (density && Key) await s3.upload({ Bucket: params.Bucket, Key, Body: density.buffer, ACL: 'private' }).promise();
      return s3.upload(params).promise().then(result => {
        // Construire l'URL publique de l'image
        let endpoint = process.env.DO_SPACES_ENDPOINT;
        if (!endpoint.startsWith('http')) {
          endpoint = `https://${endpoint}`;
        }
        const imageUrl = `${endpoint}/${params.Key}`;
        return imageUrl;
      });
    });

    // Si un fichier du lot échoue, le navigateur renverra le lot entier : on retire ceux déjà arrivés.
    const results = await Promise.allSettled(uploadPromises);
    const failure = results.find(({ status }) => status === 'rejected');
    if (failure) {
      await deleteUnreferencedFiles(sentKeys);
      throw failure.reason;
    }
    const imageUrls = results.map(({ value }) => value);

    if (!caseDoc.images) {
      caseDoc.images = {};
    }

    if (!caseDoc.images[folder]) {
      caseDoc.images[folder] = [];
    }

    caseDoc.images[folder].push(...imageUrls);
    caseDoc.markModified('images');

    const updatedCase = await caseDoc.save();
    console.log('Images ajoutées avec succès:', imageUrls);
    res.json(updatedCase);
  } catch (error) {
    console.error('Erreur lors de l\'ajout d\'images:', error);
    res.status(400).json({ message: error.message });
  }
});

// GET /:id/pixels - Contenu d'une coupe, pour le fenêtrage et le MPR : ses densités ou, à défaut, son image.
// Le stockage laisse le navigateur afficher les images mais pas lire leurs pixels : on passe donc par ici.
router.get('/:id/pixels', async (req, res) => {
  try {
    const { folder, file, kind } = req.query;
    const caseDoc = await Case.findById(req.params.id, 'user public images').lean();
    if (!caseDoc) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    if (!caseDoc.public && caseDoc.user.toString() !== req.userId) {
      return res.status(403).json({ message: 'Accès non autorisé' });
    }

    // On ne sert que les fichiers de ce cas, jamais une adresse choisie par le navigateur.
    const images = Object.prototype.hasOwnProperty.call(caseDoc.images || {}, folder) ? caseDoc.images[folder] : [];
    const imageKey = keyFromUrl(images.find(url => url.endsWith(`/${file}`)));
    const Key = kind === 'density' ? densityKey(imageKey) : imageKey;
    if (!Key) {
      return res.status(404).json({ message: 'Image non trouvée' });
    }

    const object = await s3.getObject({ Bucket: process.env.DO_SPACES_BUCKET, Key }).promise();
    // Le nom d'un fichier est unique : son contenu ne change jamais.
    res.set({ 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, max-age=31536000, immutable' });
    res.send(object.Body);
  } catch (error) {
    const missing = error.code === 'NoSuchKey' || error.name === 'CastError';
    if (!missing) console.error('Erreur lors de la lecture des pixels:', error);
    res.status(missing ? 404 : 502).json({ message: 'Lecture de l\'image impossible' });
  }
});

// POST /:id/main-image - DOIT ÊTRE AVANT /:id
router.post('/:id/main-image', upload.single('mainImage'), async (req, res) => {
  console.log('Tentative de définition de l\'image principale:', req.params.id);
  try {
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      console.log('Cas non trouvé pour l\'image principale:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    const params = {
      Bucket: process.env.DO_SPACES_BUCKET,
      Key: `${caseFolder(caseDoc)}/main-image/${uniqueFileName(req.file)}`,
      Body: req.file.buffer,
      ACL: 'public-read'
    };

    const result = await s3.upload(params).promise();
    console.log('Image principale uploadée:', result.Location);
    
    // Construire l'URL publique de l'image
    const imageUrl = `${process.env.DO_SPACES_ENDPOINT}/${params.Key}`;
    
    caseDoc.mainImage = imageUrl;
    const updatedCase = await caseDoc.save();
    console.log('Image principale mise à jour avec succès');
    res.json(updatedCase);
  } catch (error) {
    console.error('Erreur lors de la définition de l\'image principale:', error);
    res.status(400).json({ message: error.message });
  }
});

// POST /:id/folder-main-image - DOIT ÊTRE AVANT /:id
router.post('/:id/folder-main-image', upload.single('folderMainImage'), async (req, res) => {
  console.log('Tentative de définition de l\'image principale du dossier:', req.params.id, req.body.folder);
  try {
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      console.log('Cas non trouvé pour l\'image principale du dossier:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    const folder = req.body.folder;
    const params = {
      Bucket: process.env.DO_SPACES_BUCKET,
      Key: `${caseFolder(caseDoc)}/${folder}/folder-main-image/${uniqueFileName(req.file)}`,
      Body: req.file.buffer,
      ACL: 'public-read'
    };

    const result = await s3.upload(params).promise();
    console.log('Image principale du dossier uploadée:', result.Location);
    
    // Construire l'URL publique de l'image
    const imageUrl = `${process.env.DO_SPACES_ENDPOINT}/${params.Key}`;
    
    // Mettre à jour correctement la Map
    if (!caseDoc.folderMainImages) {
      caseDoc.folderMainImages = new Map();
    }
    caseDoc.folderMainImages.set(folder, imageUrl);
    
    caseDoc.markModified('folderMainImages');
    
    const updatedCase = await caseDoc.save();
    console.log('Image principale du dossier mise à jour avec succès');
    res.json(updatedCase);
  } catch (error) {
    console.error('Erreur lors de la définition de l\'image principale du dossier:', error);
    res.status(400).json({ message: error.message });
  }
});

// DELETE /:id/images - DOIT ÊTRE AVANT /:id
router.delete('/:id/images', async (req, res) => {
  console.log('Tentative de suppression d\'image:', req.params.id, req.body);
  try {
    const { folder, fileName } = req.body;
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      console.log('Cas non trouvé pour la suppression d\'image:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    if (!caseDoc.images[folder]) {
      console.log('Dossier non trouvé pour la suppression d\'image:', folder);
      return res.status(404).json({ message: 'Dossier non trouvé' });
    }

    // Le "/" évite que "1.jpg" désigne aussi "11.jpg"
    const imageIndex = caseDoc.images[folder].findIndex(path => path.endsWith(`/${fileName}`));
    if (imageIndex === -1) {
      console.log('Image non trouvée pour la suppression:', fileName);
      return res.status(404).json({ message: 'Image non trouvée' });
    }

    // Suppression de l'image de la base de données
    const [imageUrl] = caseDoc.images[folder].splice(imageIndex, 1);
    caseDoc.markModified('images');
    await caseDoc.save();

    // Suppression de l'image de DigitalOcean Spaces
    await deleteUnreferencedFiles([imageUrl]);
    console.log('Image supprimée avec succès:', imageUrl);

    res.json(caseDoc);
  } catch (error) {
    console.error('Erreur lors de la suppression de l\'image:', error);
    res.status(500).json({ message: error.message });
  }
});

// DELETE /:id/folders/:folder - DOIT ÊTRE AVANT /:id
router.delete('/:id/folders/:folder', async (req, res) => {
  console.log('Tentative de suppression du dossier:', req.params.id, req.params.folder);
  try {
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      console.log('Cas non trouvé pour la suppression du dossier:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    const folder = req.params.folder;
    const folderUrls = [...(caseDoc.images[folder] || []), caseDoc.folderMainImages?.get(folder)];

    caseDoc.folders = caseDoc.folders.filter(f => f !== folder);

    if (caseDoc.images[folder]) {
      delete caseDoc.images[folder];
      caseDoc.markModified('images');
    }

    if (caseDoc.folderMainImages?.has(folder)) {
      caseDoc.folderMainImages.delete(folder);
    }

    await caseDoc.save();
    // Suppression des images du dossier dans DigitalOcean Spaces
    await deleteUnreferencedFiles(folderUrls);
    console.log('Dossier supprimé avec succès:', folder);
    res.json(caseDoc);
  } catch (error) {
    console.error('Erreur lors de la suppression du dossier:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la suppression du dossier' });
  }
});

// PATCH /:id/reorder-images - DOIT ÊTRE AVANT /:id
router.patch('/:id/reorder-images', async (req, res) => {
  try {
    const { folder, images } = req.body;
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });

    if (!caseDoc) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    // Les mêmes images dans un autre ordre, rien d'autre.
    const current = Array.isArray(caseDoc.images?.[folder]) ? caseDoc.images[folder] : [];
    const sorted = (list) => JSON.stringify([...list].sort());
    if (!Array.isArray(images) || sorted(images) !== sorted(current)) {
      return res.status(409).json({ message: 'Les images de cette série ont changé. Recharge la page.' });
    }

    caseDoc.images[folder] = images;
    caseDoc.markModified('images'); // Important pour les objets imbriqués

    const updatedCase = await caseDoc.save();
    res.json(updatedCase);
  } catch (error) {
    console.error('Erreur lors de la réorganisation des images:', error);
    res.status(500).json({ message: error.message });
  }
});

// POST /:id/sheet-images - DOIT ÊTRE AVANT /:id
router.post('/:id/sheet-images', upload.single('file'), async (req, res) => {
  console.log('Tentative d\'upload d\'image pour la fiche:', req.params.id);
  try {
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      console.log('Cas non trouvé pour l\'upload d\'image de fiche:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    const file = req.file;
    if (!file) {
      console.log('Aucun fichier n\'a été téléchargé');
      return res.status(400).json({ message: 'Aucun fichier n\'a été téléchargé.' });
    }

    const params = {
      Bucket: process.env.DO_SPACES_BUCKET,
      Key: `${caseFolder(caseDoc)}/fiche/${uniqueFileName(file)}`,
      Body: file.buffer,
      ACL: 'public-read',
      ContentType: file.mimetype,
    };

    const result = await s3.upload(params).promise();
    console.log('Image de fiche uploadée avec succès:', result.Location);

    res.json({ location: result.Location });
  } catch (error) {
    console.error('Erreur lors du téléchargement de l\'image de la fiche:', error);
    res.status(500).json({ message: 'Erreur lors du téléchargement de l\'image' });
  }
});

// GET /:id/sheet - DOIT ÊTRE AVANT /:id
router.get('/:id/sheet', async (req, res) => {
  console.log('Tentative de récupération de la fiche:', req.params.id);
  try {
    const caseDoc = await Case.findOne({ _id: req.params.id, $or: [{ user: req.userId }, { public: true }] });
    if (!caseDoc) {
      console.log('Cas non trouvé pour la récupération de la fiche:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    console.log('Fiche récupérée avec succès');
    res.json({ title: caseDoc.title, content: caseDoc.sheet });
  } catch (error) {
    console.error('Erreur lors de la récupération de la fiche:', error);
    res.status(500).json({ message: error.message });
  }
});

// POST /:id/sheet - DOIT ÊTRE AVANT /:id
router.post('/:id/sheet', async (req, res) => {
  console.log('Tentative de mise à jour de la fiche:', req.params.id);
  try {
    const { title, content } = req.body;
    const caseDoc = await Case.findOne({ _id: req.params.id, user: req.userId });
    if (!caseDoc) {
      console.log('Cas non trouvé pour la mise à jour de la fiche:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }
    caseDoc.title = title;
    caseDoc.sheet = content;
    await caseDoc.save();
    console.log('Fiche mise à jour avec succès');
    res.json({ message: 'Fiche mise à jour avec succès' });
  } catch (error) {
    console.error('Erreur lors de la mise à jour de la fiche:', error);
    res.status(500).json({ message: error.message });
  }
});

// ==================== ROUTES GÉNÉRALES APRÈS ====================
// Ces routes utilisent des paramètres et doivent être APRÈS les routes spécifiques

// GET tous les cas de l'utilisateur connecté (route de base)
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const totalCases = await Case.countDocuments({ user: req.userId });
    const cases = await Case.find({ user: req.userId })
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 });

    res.json({
      cases,
      currentPage: page,
      totalPages: Math.ceil(totalCases / limit),
      totalCases
    });
  } catch (error) {
    console.error('Erreur détaillée lors de la récupération des cas:', error);
    res.status(500).json({ message: error.message });
  }
});

// POST nouveau cas
router.post('/', async (req, res) => {
  const newCase = new Case({
    ...writable(req.body),
    user: req.userId,
    averageRating: 0,
    ratingsCount: 0,
    views: 0,
    copies: 0
  });

  try {
    await newCase.save();
    await numberCases({ fresh: true });
    res.status(201).json(await Case.findById(newCase._id));
  } catch (error) {
    console.error('Erreur lors de la création du cas:', error);
    res.status(400).json({ message: error.message });
  }
});

// GET cas spécifique par ID - CETTE ROUTE DOIT ÊTRE À LA FIN
router.get('/:id', async (req, res) => {
  try {
    await numberCases();
    const caseDoc = await Case.findById(req.params.id);
    
    if (!caseDoc) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    // Si le cas n'est pas public et que l'utilisateur n'est pas le propriétaire
    if (!caseDoc.public && (!req.userId || caseDoc.user.toString() !== req.userId)) {
      return res.status(403).json({ message: 'Accès non autorisé' });
    }

    // Incrémenter le compteur de vues si ce n'est pas le propriétaire
    if (caseDoc.public && req.userId && caseDoc.user.toString() !== req.userId) {
      await Case.findByIdAndUpdate(req.params.id, {
        $inc: { views: 1 }
      });
    }

    const caseObject = caseDoc.toObject();

    if (caseDoc.folderMainImages instanceof Map) {
      caseObject.folderMainImages = Object.fromEntries(caseDoc.folderMainImages);
    } else {
      caseObject.folderMainImages = caseDoc.folderMainImages || {};
    }

    // Ajouter la note de l'utilisateur connecté si applicable
    if (req.userId && caseDoc.public) {
      const userRating = await CaseRating.findOne({
        case: req.params.id,
        user: req.userId
      });
      caseObject.userRating = userRating ? userRating.rating : null;
    }

    const attempt = await CaseAttempt.findOne({ case: req.params.id, user: req.userId }, 'result answer updatedAt -_id').lean();
    caseObject.attempt = attempt || null;
    caseObject.isMine = caseDoc.user.toString() === req.userId;

    res.json(caseObject);
  } catch (error) {
    console.error('Erreur lors de la récupération du cas:', error);
    res.status(500).json({ message: error.message });
  }
});

// PATCH mise à jour d'un cas - APRÈS /:id GET
router.patch('/:id', async (req, res) => {
  try {
    const updatedCase = await Case.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { $set: writable(req.body) },
      { new: true, runValidators: true }
    );

    if (!updatedCase) {
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    res.json(updatedCase);
  } catch (error) {
    console.error('Erreur lors de la mise à jour du cas:', error);
    res.status(400).json({ message: error.message });
  }
});

// DELETE supprimer un cas - APRÈS /:id GET
router.delete('/:id', async (req, res) => {
  console.log('Tentative de suppression du cas:', req.params.id);
  try {
    const deletedCase = await Case.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!deletedCase) {
      console.log('Cas non trouvé pour la suppression:', req.params.id);
      return res.status(404).json({ message: 'Cas non trouvé' });
    }

    // Supprimer aussi toutes les notes et tous les résultats associés à ce cas
    await CaseRating.deleteMany({ case: req.params.id });
    await CaseAttempt.deleteMany({ case: req.params.id });

    // Suppression des images de DigitalOcean Spaces
    await deleteUnreferencedFiles(referencedUrls(deletedCase.toObject()));

    console.log('Cas supprimé avec succès:', req.params.id);
    res.json({ message: 'Cas et images associées supprimés avec succès' });
  } catch (error) {
    console.error('Erreur lors de la suppression du cas:', error);
    res.status(500).json({ message: 'Erreur serveur lors de la suppression du cas' });
  }
});

module.exports = router;