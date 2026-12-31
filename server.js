const express = require('express');
const connectDB = require('./src/utils/db');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');

// Charger les variables d'environnement appropriées
const envFile = process.env.NODE_ENV === 'production' ? '.env.production.backend' : '.env.development.backend';
dotenv.config({ path: path.resolve(__dirname, envFile) });

const authRoutes = require('./routes/authRoutes');
const caseRoutes = require('./routes/caseRoutes');
const questionnaireRoutes = require('./routes/questionnaireRoutes');
const protocolRoutes = require('./routes/protocolRoutes'); // ← AJOUT ICI
const imageRoutes = require('./routes/imageRoutes');

const app = express();
const PORT = process.env.PORT || 5002;

// L'hébergeur est devant le serveur : la vraie adresse du visiteur est la dernière qu'il ajoute.
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.set('query parser', 'simple'); // « ?champ[$ne]=… » ne devient pas une recherche dans la base
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...(process.env.NODE_ENV === 'production' && { 'Strict-Transport-Security': 'max-age=31536000' }),
  });
  next();
});

// Middleware
const allowedOrigins = process.env.NODE_ENV === 'production' 
  ? [
      'https://seal-app-2-piuqm.ondigitalocean.app',
      'https://rifim-radiologie.com',
      'https://www.rifim-radiologie.com'
    ]
  : [
      'http://localhost:3000',
      'http://127.0.0.1:3000'
    ];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      console.log('Origine non autorisée:', origin);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Serve uploaded files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Connect to MongoDB
connectDB();

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/cases', caseRoutes);
app.use('/api/questionnaires', questionnaireRoutes);
app.use('/api/protocols', protocolRoutes); // ← AJOUT ICI
app.use('/api', imageRoutes.router);

// Serve static files from the React app in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, 'build')));
  
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'build', 'index.html'));
  });
}

// Error handling middleware
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Ce fichier est trop lourd.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Le contenu est trop lourd. Allège les images collées dans le texte.' });
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ message: err.type ? 'Demande incorrecte.' : err.message });
  console.error(err.stack);
  return res.status(500).json({ message: 'Le serveur a rencontré une erreur.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server is running on port ${PORT}`);
  console.log('Allowed origins:', allowedOrigins);
});