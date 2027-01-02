// Vingt protocoles d'IRM ostéo-articulaire, prêts à être importés.
const [genou, hanche, cheville, pied] = require('./membre-inferieur');
const [coiffe, instabilite, poignet] = require('./membre-superieur');
const [lombaire, sacroIliaques, tumeur] = require('./rachis-bassin-parties-molles');
const [coude, doigts, mains] = require('./coude-et-mains');
const [cervical, spondylodiscite, pubalgie, tumeurOsseuse] = require('./rachis-pubis-os');
const [muscle, prothese, avantPied] = require('./muscle-prothese-avant-pied');
const { defauts } = require('./controle');

const relus = [genou, coiffe, instabilite, poignet, hanche, cheville, lombaire, sacroIliaques, pied, tumeur];
// Importés « En révision » : le site les signale « à vérifier » jusqu'à ce que leur auteur les valide.
const aVerifier = [coude, doigts, mains, cervical, spondylodiscite, pubalgie, tumeurOsseuse, muscle, prothese, avantPied];

const protocoles = [...relus, ...aVerifier].map((p) => ({
  ...p,
  imagingType: 'IRM',
  status: aVerifier.includes(p) ? 'En révision' : 'Brouillon',
  public: false,
  sequences: p.sequences.map((s, i) => ({ ...s, id: `seq-${i + 1}`, order: i })),
}));

const erreurs = protocoles.flatMap(defauts);
if (erreurs.length) throw new Error(`Protocoles à corriger :\n${erreurs.join('\n')}`);

module.exports = protocoles;
