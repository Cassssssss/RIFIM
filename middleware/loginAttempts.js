// Freine les essais de mots de passe. Les compteurs sont en mémoire : ils repartent de zéro au redémarrage.
const WINDOW = 15 * 60 * 1000;
// Un hôpital entier peut sortir par la même adresse : on y est donc bien plus tolérant.
const LIMITS = { couple: 10, account: 50, address: 100 };

const attempts = new Map();

const keysOf = (req) => {
  const address = req.ip;
  const account = String(req.body?.username ?? '').toLowerCase().slice(0, 100);
  return { couple: `couple:${address}:${account}`, account: `account:${account}`, address: `address:${address}` };
};

const current = (key, now) => {
  const entry = attempts.get(key);
  return entry && entry.until > now ? entry : null;
};

const clean = (now) => attempts.forEach((entry, key) => { if (entry.until <= now) attempts.delete(key); });

const limitAttempts = (req, res, next) => {
  const now = Date.now();
  const blocked = Object.entries(keysOf(req))
    .map(([kind, key]) => (current(key, now)?.count >= LIMITS[kind] ? attempts.get(key).until : 0))
    .reduce((latest, until) => Math.max(latest, until), 0);
  if (!blocked) return next();
  const minutes = Math.max(1, Math.ceil((blocked - now) / 60000));
  res.set('Retry-After', String(Math.ceil((blocked - now) / 1000)));
  return res.status(429).json({ message: `Trop d'essais. Réessaie dans ${minutes} minute${minutes > 1 ? 's' : ''}.` });
};

const noteFailure = (req) => {
  const now = Date.now();
  if (attempts.size > 5000) clean(now);
  Object.values(keysOf(req)).forEach((key) => {
    const entry = current(key, now) || { count: 0, until: now + WINDOW };
    entry.count += 1;
    attempts.set(key, entry);
  });
};

// Une connexion réussie efface les essais de cette personne, pas ceux des autres à la même adresse.
const noteSuccess = (req) => {
  const { couple, account } = keysOf(req);
  attempts.delete(couple);
  attempts.delete(account);
};

module.exports = { limitAttempts, noteFailure, noteSuccess };
