// Réception des fichiers envoyés : des images seulement, et pas de fichier démesuré.
const multer = require('multer');

const MEGA = 1024 * 1024;
// Un SVG peut contenir du code : il est refusé.
const isPicture = ({ mimetype }) => /^image\//.test(mimetype) && !/svg/.test(mimetype);
const refusal = () => Object.assign(new Error("Ce fichier n'est pas une image acceptée."), { status: 415 });

// `except` : champs qui ne contiennent pas d'images, comme les densités d'un scanner.
module.exports = ({ megabytes, except = [] }) => multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: megabytes * MEGA },
  fileFilter: (req, file, done) => (except.includes(file.fieldname) || isPicture(file) ? done(null, true) : done(refusal())),
});
