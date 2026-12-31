// « Cas 12 » : un numéro donné une fois pour toutes à chaque cas, du plus ancien au plus récent.
// Il est le même dans toutes les listes et pour tout le monde, et ne change pas quand un autre cas arrive ou part.
const Case = require('../models/Case');

const unnumbered = { number: { $exists: false } };
const PAUSE = 30000;
let running = null;
let checkedAt = 0;

const numberAll = async () => {
  const waiting = await Case.find(unnumbered, '_id').sort({ createdAt: 1, _id: 1 }).lean();
  for (const { _id } of waiting) {
    // Deux serveurs peuvent numéroter en même temps : l'index unique refuse un doublon, on reprend alors au suivant.
    for (let tries = 0; tries < 20; tries += 1) {
      const last = await Case.findOne({ number: { $exists: true } }, 'number').sort({ number: -1 }).lean();
      try {
        await Case.updateOne({ _id, ...unnumbered }, { $set: { number: (last?.number || 0) + 1 } }, { timestamps: false });
        break;
      } catch (error) {
        if (error.code !== 11000) throw error;
      }
    }
  }
};

/**
 * Numérote les cas qui ne le sont pas encore ; ne fait presque rien quand ils le sont tous.
 * `fresh` : un cas vient d'être créé, on n'attend pas la prochaine vérification.
 */
module.exports = async ({ fresh = false } = {}) => {
  if (!running && !fresh && Date.now() - checkedAt < PAUSE) return;
  if (running && fresh) await running; // celui en cours a pu commencer avant l'arrivée du nouveau cas
  if (!running) {
    running = (async () => {
      if (await Case.exists(unnumbered)) {
        await Case.init(); // l'index unique doit exister avant le premier numéro
        await numberAll();
      }
      checkedAt = Date.now();
    })()
      // Sans numéro, un cas reste lisible : la liste ne doit pas tomber en panne pour autant.
      .catch((error) => console.error('Numérotation des cas impossible :', error))
      .finally(() => { running = null; });
  }
  await running;
};
