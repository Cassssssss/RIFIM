// Ajoute les dix protocoles, en brouillons privés, au compte indiqué.
//
//   node scripts/protocoles-irm-osteo/importer.js NOM_UTILISATEUR            montre ce qui serait ajouté
//   node scripts/protocoles-irm-osteo/importer.js NOM_UTILISATEUR --ecrire   ajoute vraiment
//
// Un protocole dont le titre existe déjà dans le compte est laissé tel quel.
const path = require('path');
const mongoose = require('mongoose');
const envFile = process.env.NODE_ENV === 'production' ? '.env.production.backend' : '.env.development.backend';
require('dotenv').config({ path: path.resolve(__dirname, '../..', envFile) });

const User = require('../../models/User');
const Protocol = require('../../models/Protocol');
const protocoles = require('./index');

async function main() {
  const [nom, option] = process.argv.slice(2);
  if (!nom) throw new Error('Indiquer le nom du compte.');
  const ecrire = option === '--ecrire';
  await mongoose.connect(process.env.MONGODB_URI);
  const user = await User.findOne({ username: nom });
  if (!user) throw new Error(`Aucun compte « ${nom} ».`);

  for (const protocole of protocoles) {
    const existe = await Protocol.exists({ user: user._id, title: protocole.title });
    if (existe) { console.log(`déjà là    ${protocole.title}`); continue; }
    const doc = new Protocol({ ...protocole, user: user._id });
    await doc.validate();
    if (ecrire) await doc.save();
    console.log(`${ecrire ? 'ajouté    ' : 'à ajouter '} ${protocole.title}`);
  }
}

main()
  .catch((error) => { console.error(error.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
