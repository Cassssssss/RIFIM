const mongoose = require('mongoose');

// Image d'exemple : l'adresse, ce qu'elle montre et d'où elle vient.
const ImageSchema = new mongoose.Schema({
  url: { type: String, default: '' },
  views: { type: [String], default: [] },  // Plan et contraste de chaque vignette, de gauche à droite
  caption: { type: String, default: '' },
  credit: { type: String, default: '' },   // Auteurs, revue, année
  license: { type: String, default: '' },  // Ex. « CC BY 4.0 »
  source: { type: String, default: '' }    // Lien vers l'article
}, { _id: false });

// Version d'un protocole (rapide, idéale…). Les séquences disent à quelles
// versions elles appartiennent ; sans version, le protocole n'en a qu'une.
const VersionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, default: '' },
  useWhen: { type: String, default: '' },
  basedOn: { type: String, default: '' }   // Étude ou recommandation dont vient cette version
}, { _id: false });

// Schéma pour une séquence ou temps d'acquisition
const SequenceSchema = new mongoose.Schema({
  id: {
    type: String,
    // ✅ SUPPRIMÉ : required: true
  },
  name: {
    type: String,
    // ✅ SUPPRIMÉ : required: true
    default: ''
  },
  description: {
    type: String,
    default: ''
  },
  justification: {
    type: String,
    // ✅ SUPPRIMÉ : required: true // Chaque séquence doit être justifiée
    default: ''
  },
  technicalParameters: {
    type: Object, // Paramètres techniques (TR, TE, épaisseur de coupe, etc.)
    default: {}
  },
  order: {
    type: Number,
    default: 0 // Ordre d'exécution des séquences
  },
  duration: {
    type: String, // Durée estimée (ex: "3min 30s")
    default: ''
  },
  basedOn: {
    type: String, // Étude ou recommandation qui propose cette séquence
    default: ''
  },
  onlyIf: {
    type: String, // Séquence facultative : dans quel cas la faire. Vide : pour tout le monde
    default: ''
  },
  versions: {
    type: [String], // Identifiants des versions qui comprennent cette séquence
    default: []
  },
  images: {
    type: [ImageSchema],
    default: []
  }
});

// Schéma pour les paramètres d'acquisition généraux
const AcquisitionParametersSchema = new mongoose.Schema({
  fieldStrength: String,        // Force du champ magnétique (ex: "1.5T", "3T")
  coil: String,                 // Antenne utilisée (ex: "Antenne tête 32 canaux")
  position: String,             // Position du patient (ex: "Décubitus dorsal")
  contrast: {
    used: { type: Boolean, default: false },
    agent: String,              // Agent de contraste utilisé
    dose: String,               // Dosage
    injectionProtocol: String   // Protocole d'injection
  },
  preparation: {
    type: String,
    default: ''                 // Instructions de préparation patient
  }
});

// Schéma pour les notes/évaluations - NOUVEAU SYSTÈME DE NOTATION
const RatingSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  rating: {
    type: Number,
    required: true,
    min: 0,
    max: 10,
    validate: {
      validator: function(value) {
        // Vérifier que la note est un multiple de 0.5
        return (value * 2) % 1 === 0;
      },
      message: 'La note doit être un multiple de 0.5 (ex: 3.5, 7.0, 9.5)'
    }
  },
  comment: {
    type: String,
    default: '',
    maxlength: 500
  },
  date: {
    type: Date,
    default: Date.now
  }
});

// Schéma principal du protocole
const ProtocolSchema = new mongoose.Schema({
  title: {
    type: String,
    // ✅ SUPPRIMÉ : required: true,
    trim: true,
    default: 'Protocole sans titre'
  },
  
  // Classification du protocole
  imagingType: {
    type: String,
    // ✅ SUPPRIMÉ : required: true,
    enum: ['IRM', 'Scanner', 'Échographie', 'Radiographie', 'Mammographie', 'Médecine Nucléaire', 'Angiographie'],
    default: ''
  },
  
  anatomicalRegion: {
    type: String,
    // ✅ SUPPRIMÉ : required: true,
    enum: [
      'Céphalée', 'Cervical', 'Thorax', 'Abdomen', 'Pelvis', 
      'Rachis', 'Membre Supérieur', 'Membre Inférieur', 
      'Vaisseaux', 'Cœur', 'Sein', 'Autre'
    ],
    default: ''
  },
  
  // Indication clinique
  indication: {
    type: String,
    // ✅ SUPPRIMÉ : required: true,
    trim: true,
    default: ''
  },
  
  // Description générale du protocole
  description: {
    type: String,
    default: ''
  },
  
  // Séquences/Temps d'acquisition avec justifications
  sequences: [SequenceSchema],

  // Versions du protocole, de la plus courte à la plus complète
  versions: {
    type: [VersionSchema],
    default: []
  },
  defaultVersion: { type: String, default: '' }, // Version affichée d'abord. Vide : choisie toute seule
  
  // Paramètres d'acquisition généraux
  acquisitionParameters: AcquisitionParametersSchema,
  
  // Contre-indications
  contraindications: [{
    type: String,
    trim: true
  }],
  
  // Avantages de ce protocole
  advantages: [{
    type: String,
    trim: true
  }],
  
  // Limitations/Inconvénients
  limitations: [{
    type: String,
    trim: true
  }],
  
  // Durée totale estimée
  estimatedDuration: {
    type: String,
    default: ''
  },
  
  // Coût estimé (optionnel)
  estimatedCost: {
    type: String,
    default: ''
  },
  
  // Références bibliographiques
  references: [{
    title: String,
    authors: String,
    journal: String,
    year: Number,
    url: String
  }],
  
  // Propriétaire du protocole
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true // ← GARDÉ car nécessaire pour la sécurité
  },
  
  // Visibilité publique
  public: {
    type: Boolean,
    default: false
  },
  
  // Tags pour la recherche et filtrage
  tags: [{
    type: String,
    trim: true
  }],
  
  // Niveau de difficulté/complexité
  complexity: {
    type: Number,
    min: 1,
    max: 5,
    default: 1
  },
  
  // Statut du protocole
  status: {
    type: String,
    enum: ['Brouillon', 'Validé', 'En révision'],
    default: 'Brouillon'
  },
  
  // Version du protocole
  version: {
    type: String,
    default: '1.0'
  },
  
  // Historique des modifications
  changelog: [{
    version: String,
    date: { type: Date, default: Date.now },
    changes: String,
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }],
  
  // Statistiques d'utilisation
  stats: {
    views: { type: Number, default: 0 },
    likes: { type: Number, default: 0 },
    copies: { type: Number, default: 0 }
  },
  
  // NOUVEAU SYSTÈME DE NOTATION - Remplace l'ancien système reviews
  ratings: [RatingSchema],
  
  // Moyenne des notes calculée automatiquement
  averageRating: {
    type: Number,
    default: 0,
    min: 0,
    max: 10
  },
  
  // Nombre total de notes
  ratingsCount: {
    type: Number,
    default: 0
  }
  
}, {
  timestamps: true // Ajoute automatiquement createdAt et updatedAt
});

// Index pour améliorer les performances de recherche
ProtocolSchema.index({ imagingType: 1, anatomicalRegion: 1 });
ProtocolSchema.index({ user: 1 });
ProtocolSchema.index({ public: 1 });
ProtocolSchema.index({ tags: 1 });
ProtocolSchema.index({ averageRating: -1 }); // Index pour trier par note
ProtocolSchema.index({ ratingsCount: -1 }); // Index pour trier par popularité
ProtocolSchema.index({ title: 'text', description: 'text', indication: 'text' });
ProtocolSchema.index({ 'ratings.user': 1 }); // Index pour vérifier si un utilisateur a déjà noté

// Lit « 3min 30s », « 3 min 30 », « 45 s » ou « 1h10 » et renvoie des minutes.
const parseMinutes = (text) => {
  const value = String(text || '').toLowerCase();
  const hours = value.match(/(\d+)\s*h/);
  const minutes = value.match(/(\d+)\s*min/) || value.match(/h\s*(\d+)/) || value.match(/^\s*(\d+)\s*$/);
  const seconds = value.match(/min\s*(\d+)/) || value.match(/(\d+)\s*s/);
  return (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0) + (seconds ? Number(seconds[1]) / 60 : 0);
};

const formatMinutes = (total) => {
  const rounded = Math.round(total);
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  if (hours === 0) return `${minutes}min`;
  return `${hours}h${minutes > 0 ? ` ${minutes}min` : ''}`;
};

// Durée totale. Avec plusieurs versions : de la plus courte à la plus longue.
ProtocolSchema.methods.calculateTotalDuration = function() {
  const sum = (sequences) => sequences.reduce((total, sequence) => total + (sequence.onlyIf ? 0 : parseMinutes(sequence.duration)), 0);

  if (this.versions && this.versions.length > 0) {
    const totals = this.versions
      .map((version) => sum(this.sequences.filter((sequence) => sequence.versions.includes(version.id))))
      .filter((total) => total > 0);
    if (totals.length === 0) return 'Non spécifiée';
    const [min, max] = [Math.min(...totals), Math.max(...totals)].map(Math.round);
    return min === max ? formatMinutes(max) : `${formatMinutes(min)} à ${formatMinutes(max)}`;
  }

  const total = sum(this.sequences);
  return total === 0 ? 'Non spécifiée' : formatMinutes(total);
};

// Méthode pour recalculer les statistiques de notation
ProtocolSchema.methods.updateRatingStats = function() {
  if (this.ratings.length === 0) {
    this.averageRating = 0;
    this.ratingsCount = 0;
    return;
  }
  
  const total = this.ratings.reduce((sum, rating) => sum + rating.rating, 0);
  this.averageRating = Number((total / this.ratings.length).toFixed(1));
  this.ratingsCount = this.ratings.length;
};

// Middleware pour recalculer les stats avant sauvegarde
ProtocolSchema.pre('save', function(next) {
  // Recalculer la durée estimée
  if (this.sequences && this.sequences.length > 0) {
    this.estimatedDuration = this.calculateTotalDuration();
  }
  
  // Recalculer les stats de notation si nécessaire
  if (this.ratings && this.ratings.length > 0) {
    this.updateRatingStats();
  }
  
  next();
});

module.exports = mongoose.model('Protocol', ProtocolSchema);