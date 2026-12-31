// « Se tester » : ce qu'une personne a répondu à un cas, et si elle l'avait trouvé.
// Une seule ligne par personne et par cas : la dernière fois remplace la précédente.
const mongoose = require('mongoose');

const caseAttemptSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  case: { type: mongoose.Schema.Types.ObjectId, ref: 'Case', required: true },
  answer: { type: String, trim: true, maxlength: 2000, default: '' },
  result: { type: String, enum: ['found', 'review'], required: true },
}, { timestamps: true });

caseAttemptSchema.index({ user: 1, case: 1 }, { unique: true });

module.exports = mongoose.model('CaseAttempt', caseAttemptSchema);
