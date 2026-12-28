// Vérifie que supprimer un cas, un dossier ou une image n'efface jamais les fichiers d'un autre cas.
// Lancer avec : node --test tests/caseStorage.test.js   (nécessite `mongod` dans le PATH, ou MONGOD_BIN)
// Aucun accès à la vraie base ni au vrai stockage : mongod temporaire et faux client Spaces.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const ENDPOINT = 'https://faux-bucket.example.test';
process.env.DO_SPACES_ENDPOINT = ENDPOINT;
process.env.DO_SPACES_BUCKET = 'faux-bucket';
process.env.JWT_SECRET = 'secret-de-test';

// ==================== FAUX STOCKAGE ====================
const files = new Map();
const reply = (action) => ({ promise: async () => action() });
const fakeS3 = {
  upload: ({ Key, Body }) => reply(() => { files.set(Key, Body); return { Location: `${ENDPOINT}/${Key}` }; }),
  deleteObject: ({ Key }) => reply(() => { files.delete(Key); return {}; }),
  deleteObjects: ({ Delete: { Objects } }) => reply(() => {
    if (Objects.length > 1000) throw new Error('MalformedXML : 1000 clés au maximum');
    Objects.forEach(({ Key }) => files.delete(Key));
    return {};
  }),
  listObjectsV2: ({ Prefix }) => reply(() => ({
    Contents: [...files.keys()].filter(key => key.startsWith(Prefix)).slice(0, 1000).map(Key => ({ Key }))
  }))
};
const spacesPath = require.resolve('../src/utils/spacesConfig');
require.cache[spacesPath] = { id: spacesPath, filename: spacesPath, loaded: true, exports: fakeS3 };

const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const Case = require('../models/Case');
const caseRoutes = require('../routes/caseRoutes');

// ==================== ENVIRONNEMENT TEMPORAIRE ====================
let mongod, dbPath, server, baseUrl;
const alice = new mongoose.Types.ObjectId();
const bob = new mongoose.Types.ObjectId();

const freePort = () => new Promise((resolve, reject) => {
  const probe = net.createServer().once('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});

before(async () => {
  console.log = () => {}; // Les routes sont très bavardes
  dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'creationq-test-'));
  const port = await freePort();
  mongod = spawn(process.env.MONGOD_BIN || 'mongod',
    ['--dbpath', dbPath, '--port', String(port), '--bind_ip', '127.0.0.1', '--nounixsocket'], { stdio: 'ignore' });
  await Promise.race([
    mongoose.connect(`mongodb://127.0.0.1:${port}/creationq-test`, { serverSelectionTimeoutMS: 20000 }),
    new Promise((_, reject) => mongod.once('error', reject))
  ]);

  const app = express();
  app.use(express.json());
  app.use('/api/cases', caseRoutes);
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/cases`;
});

after(async () => {
  server?.close();
  await mongoose.disconnect();
  if (mongod?.pid) {
    const exited = new Promise(resolve => mongod.once('exit', resolve));
    mongod.kill();
    await exited;
  }
  if (dbPath) fs.rmSync(dbPath, { recursive: true, force: true });
});

beforeEach(async () => {
  files.clear();
  await Case.deleteMany({});
});

// ==================== OUTILS ====================
const call = async (user, method, url, body) => {
  const isForm = body instanceof FormData;
  const response = await fetch(`${baseUrl}${url}`, {
    method,
    headers: {
      Authorization: `Bearer ${jwt.sign({ userId: user }, process.env.JWT_SECRET)}`,
      ...(body && !isForm && { 'Content-Type': 'application/json' })
    },
    body: isForm ? body : body && JSON.stringify(body)
  });
  const data = await response.json();
  assert.ok(response.ok, `${method} ${url} : ${response.status} ${JSON.stringify(data)}`);
  return data;
};

const form = (field, name, content, fields = {}) => {
  const data = new FormData();
  Object.entries(fields).forEach(([key, value]) => data.append(key, value));
  data.append(field, new Blob([content]), name);
  return data;
};

// Cas complet créé par les routes : une image, une image principale, une image de dossier
const createCase = async (user, title, content) => {
  const { _id } = await call(user, 'POST', '', { title, folders: [], images: {} });
  await call(user, 'POST', `/${_id}/folders`, { folderName: 'IRM' });
  await call(user, 'POST', `/${_id}/images`, form('images', '1.jpg', content, { folder: 'IRM' }));
  await call(user, 'POST', `/${_id}/main-image`, form('mainImage', 'main.jpg', content));
  return call(user, 'POST', `/${_id}/folder-main-image`, form('folderMainImage', 'cover.jpg', content, { folder: 'IRM' }));
};

// Ancien cas, enregistré avec un chemin qui ne dépend que du titre
const createLegacyCase = (user, names, extra = {}) => {
  const url = (name) => {
    files.set(`rifim/genou/${name}`, 'ancien');
    return `${ENDPOINT}/rifim/genou/${name}`;
  };
  return Case.create({
    title: 'Genou', user, folders: ['IRM'], images: { IRM: names.map(name => url(`IRM/${name}`)) }, ...extra
  });
};

const keyOf = (url) => url.slice(url.indexOf('rifim/'));
const keysOf = ({ images, mainImage, folderMainImages }) => (
  [...Object.values(images).flat(), mainImage, ...Object.values(folderMainImages)].map(keyOf));
const assertStored = (keys, content) => keys.forEach(key => (
  assert.equal(files.get(key)?.toString(), content, `fichier absent ou modifié : ${key}`)));

// ==================== SUPPRESSION D'UN CAS ====================
test('deux cas de même titre ont des fichiers distincts, et supprimer A laisse B intact', async () => {
  const a = await createCase(alice, 'Genou', 'image de A');
  const b = await createCase(bob, 'Genou', 'image de B');
  keysOf(a).forEach(key => assert.ok(key.includes(a._id), key));
  assertStored(keysOf(a), 'image de A');

  await call(alice, 'DELETE', `/${a._id}`);

  assertStored(keysOf(b), 'image de B');
  assert.deepEqual([...files.keys()].sort(), keysOf(b).sort());
});

test('anciens cas de même titre : supprimer A garde les fichiers de B, même partagés', async () => {
  const a = await createLegacyCase(alice, ['a.jpg', 'commun.jpg']);
  await createLegacyCase(bob, ['b.jpg', 'commun.jpg']);

  await call(alice, 'DELETE', `/${a._id}`);

  assert.deepEqual([...files.keys()].sort(), ['rifim/genou/IRM/b.jpg', 'rifim/genou/IRM/commun.jpg']);
});

test('supprimer un original laisse sa copie intacte, supprimer ensuite la copie efface tout', async () => {
  const original = await createCase(alice, 'Genou', 'original');
  await call(alice, 'PATCH', `/${original._id}/togglePublic`);
  const { case: copy } = await call(bob, 'POST', `/${original._id}/copy`);
  assert.notEqual(copy._id, original._id);

  await call(alice, 'DELETE', `/${original._id}`);
  assertStored(keysOf(copy), 'original');

  await call(bob, 'DELETE', `/${copy._id}`);
  assert.equal(files.size, 0);
});

test('supprimer un cas isolé efface tous ses fichiers, au-delà de 1000 images et même renommé', async () => {
  const names = Array.from({ length: 1200 }, (_, index) => `${index}.jpg`);
  const isolated = await createLegacyCase(alice, names, { mainImage: `${ENDPOINT}/rifim/genou/main-image/main.jpg` });
  files.set('rifim/genou/main-image/main.jpg', 'ancien');
  await call(alice, 'PATCH', `/${isolated._id}`, { title: 'Nouveau titre' });

  await call(alice, 'DELETE', `/${isolated._id}`);

  assert.equal(files.size, 0);
});

test('une même image enregistrée avec et sans https:// compte comme une seule', async () => {
  const a = await createLegacyCase(alice, ['a.jpg']);
  await Case.create({ title: 'Autre', user: bob, mainImage: a.images.IRM[0].replace('https://', '') });

  await call(alice, 'DELETE', `/${a._id}`);

  assert.ok(files.has('rifim/genou/IRM/a.jpg'));
});

// ==================== SUPPRESSION D'UN DOSSIER ====================
test('supprimer un dossier efface ses fichiers, pas ceux du cas de même titre', async () => {
  const a = await createLegacyCase(alice, ['a.jpg', 'commun.jpg'], {
    mainImage: `${ENDPOINT}/rifim/genou/main-image/main.jpg`,
    folderMainImages: { IRM: `${ENDPOINT}/rifim/genou/IRM/folder-main-image/cover.jpg` }
  });
  files.set('rifim/genou/main-image/main.jpg', 'ancien');
  files.set('rifim/genou/IRM/folder-main-image/cover.jpg', 'ancien');
  await createLegacyCase(bob, ['b.jpg', 'commun.jpg']);

  await call(alice, 'DELETE', `/${a._id}/folders/IRM`);

  assert.deepEqual([...files.keys()].sort(),
    ['rifim/genou/IRM/b.jpg', 'rifim/genou/IRM/commun.jpg', 'rifim/genou/main-image/main.jpg']);
  // Le cas relu depuis la base ne doit plus pointer vers les fichiers effacés
  const reloaded = await call(alice, 'GET', `/${a._id}`);
  assert.deepEqual(reloaded.folders, []);
  assert.equal(reloaded.images?.IRM, undefined);
  assert.equal(reloaded.folderMainImages.IRM, undefined);
});

test('un dossier dont le nom contient un point se supprime aussi', async () => {
  const { _id } = await call(alice, 'POST', '', { title: 'Genou', folders: [], images: {} });
  await call(alice, 'POST', `/${_id}/folders`, { folderName: 'T2 3.0mm' });
  await call(alice, 'POST', `/${_id}/images`, form('images', '1.jpg', 'x', { folder: 'T2 3.0mm' }));

  await call(alice, 'DELETE', `/${_id}/folders/${encodeURIComponent('T2 3.0mm')}`);

  assert.equal(files.size, 0);
});

// ==================== SUPPRESSION D'UNE IMAGE ====================
test('supprimer une image efface son fichier, et seulement le sien', async () => {
  const a = await createLegacyCase(alice, ['11.jpg', '1.jpg', 'commun.jpg']);
  await createLegacyCase(bob, ['commun.jpg']);

  await call(alice, 'DELETE', `/${a._id}/images`, { folder: 'IRM', fileName: '1.jpg' });
  assert.deepEqual([...files.keys()].sort(), ['rifim/genou/IRM/11.jpg', 'rifim/genou/IRM/commun.jpg']);

  const updated = await call(alice, 'DELETE', `/${a._id}/images`, { folder: 'IRM', fileName: 'commun.jpg' });
  assert.deepEqual(updated.images.IRM, [`${ENDPOINT}/rifim/genou/IRM/11.jpg`]);
  assert.ok(files.has('rifim/genou/IRM/commun.jpg'));
});

// ==================== ENVOIS DE MÊME NOM ====================
test('renvoyer une image sous le même nom ne change pas celle des copies', async () => {
  const original = await createCase(alice, 'Genou', 'original');
  await call(alice, 'PATCH', `/${original._id}/togglePublic`);
  const { case: copy } = await call(bob, 'POST', `/${original._id}/copy`);

  await call(alice, 'POST', `/${original._id}/images`, form('images', '1.jpg', 'nouveau', { folder: 'IRM' }));
  await call(alice, 'POST', `/${original._id}/main-image`, form('mainImage', 'main.jpg', 'nouveau'));
  const updated = await call(alice, 'POST', `/${original._id}/folder-main-image`,
    form('folderMainImage', 'cover.jpg', 'nouveau', { folder: 'IRM' }));

  assertStored(keysOf(copy), 'original');
  assertStored([updated.images.IRM[1], updated.mainImage, updated.folderMainImages.IRM].map(keyOf), 'nouveau');
});

test('deux images de même nom dans un dossier restent distinctes, y compris à la suppression', async () => {
  const { _id } = await call(alice, 'POST', '', { title: 'Genou', folders: [], images: {} });
  await call(alice, 'POST', `/${_id}/folders`, { folderName: 'IRM' });
  await call(alice, 'POST', `/${_id}/images`, form('images', '1.jpg', 'première', { folder: 'IRM' }));
  const { images } = await call(alice, 'POST', `/${_id}/images`, form('images', '1.jpg', 'seconde', { folder: 'IRM' }));

  // Le frontend désigne l'image à supprimer par le dernier segment de son URL
  await call(alice, 'DELETE', `/${_id}/images`, { folder: 'IRM', fileName: images.IRM[1].split('/').pop() });

  assert.deepEqual([...files.values()].map(String), ['première']);
  assertStored([keyOf(images.IRM[0])], 'première');
});

test('les images de fiche de deux cas de même titre ne s\'écrasent pas', async () => {
  const [a, b] = await Promise.all([alice, bob].map(user => call(user, 'POST', '', { title: 'Genou' })));
  const first = await call(alice, 'POST', `/${a._id}/sheet-images`, form('file', 'schéma.png', 'fiche de A'));
  const second = await call(bob, 'POST', `/${b._id}/sheet-images`, form('file', 'schéma.png', 'fiche de B'));

  assertStored([keyOf(first.location)], 'fiche de A');
  assertStored([keyOf(second.location)], 'fiche de B');
});

// CaseImporter reconnaît ainsi les lots déjà envoyés quand il reprend après une coupure
test('le nom enregistré garde le début du nom d\'origine et son extension', async () => {
  const { _id } = await call(alice, 'POST', '', { title: 'Genou', images: {} });
  const { images } = await call(alice, 'POST', `/${_id}/images`, form('images', 'run1-1-0001.jpg', 'x', { folder: 'IRM' }));

  assert.match(images.IRM[0], /\/run1-1-0001\.(.+\.)?jpg$/);
});
