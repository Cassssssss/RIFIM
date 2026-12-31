// Dix protocoles d'IRM ostéo-articulaire, prêts à être importés.
const [genou, hanche, cheville, pied] = require('./membre-inferieur');
const [coiffe, instabilite, poignet] = require('./membre-superieur');
const [lombaire, sacroIliaques, tumeur] = require('./rachis-bassin-parties-molles');

module.exports = [genou, coiffe, instabilite, poignet, hanche, cheville, lombaire, sacroIliaques, pied, tumeur].map((p) => ({
  ...p,
  imagingType: 'IRM',
  status: 'Brouillon',
  public: false,
  sequences: p.sequences.map((s, i) => ({ ...s, id: `seq-${i + 1}`, order: i })),
}));
