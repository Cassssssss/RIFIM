// Le texte cherché est pris à la lettre : « ( » ou « * » n'ont pas de sens particulier.
module.exports = (value) => (typeof value === 'string' ? value.slice(0, 200).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '');
