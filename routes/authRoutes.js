const express = require('express');
const router = express.Router();
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { limitAttempts, noteFailure, noteSuccess } = require('../middleware/loginAttempts');

const MIN_PASSWORD = 8;

// Du texte uniquement : un objet serait lu comme une recherche par la base de données.
const readCredentials = (req, res, next) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    return res.status(400).json({ message: "Nom d'utilisateur et mot de passe requis" });
  }
  return next();
};

router.post('/register', readCredentials, limitAttempts, async (req, res) => {
  try {
    const username = req.body.username.trim();
    const { password } = req.body;
    if (username.length > 60) {
      return res.status(400).json({ message: "Ce nom d'utilisateur est trop long" });
    }
    if (password.length < MIN_PASSWORD) {
      return res.status(400).json({ message: `Le mot de passe doit faire au moins ${MIN_PASSWORD} caractères` });
    }
    if (await User.findOne({ username })) {
      noteFailure(req);
      return res.status(400).json({ message: "Nom d'utilisateur déjà pris" });
    }
    await new User({ username, password }).save();
    return res.status(201).json({ message: 'Utilisateur créé avec succès' });
  } catch (error) {
    // Deux inscriptions au même nom au même instant : la base refuse la seconde.
    if (error.code === 11000) return res.status(400).json({ message: "Nom d'utilisateur déjà pris" });
    console.error("Erreur lors de l'inscription:", error);
    return res.status(500).json({ message: "Erreur lors de l'inscription" });
  }
});

router.post('/login', readCredentials, limitAttempts, async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username });
    if (!user || !(await user.comparePassword(password))) {
      noteFailure(req);
      return res.status(401).json({ message: 'Identifiants incorrects' });
    }
    noteSuccess(req);
    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '8h' });
    return res.json({ token, userId: user._id, username: user.username });
  } catch (error) {
    console.error('Erreur lors de la connexion:', error);
    return res.status(500).json({ message: 'Erreur lors de la connexion' });
  }
});

module.exports = router;
