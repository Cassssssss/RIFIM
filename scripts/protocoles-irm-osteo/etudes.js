// Le relevé des études, fait AVANT de choisir un protocole.
//
// Ordre de travail pour un nouveau protocole :
//   1. partir de la question clinique, sans liste de séquences en tête ;
//   2. relever ce que proposent les sociétés savantes et les études : pour tous, selon le patient,
//      et pour les causes voisines qui donnent la même douleur (c'est là qu'on oublie une séquence) ;
//   3. écrire ce relevé ici, et les études lues dans etudes-lues.json ;
//   4. seulement ensuite, écrire le protocole.
//
// reprise(ce que propose la source, source, séquence du protocole)
// ecartee(ce que propose la source, source, raison)
// controle.js refuse un protocole sans relevé, ou qui s'en écarte sans raison écrite.
const LUES = require('./etudes-lues.json');

const reprise = (quoi, source, sequence) => ({ quoi, source, sequence });
const ecartee = (quoi, source, raison) => ({ quoi, source, raison });

const RELEVES = {
  'IRM du genou, traumatisme et dérangement interne': {
    pourTous: [
      reprise('sagittal DP FS', 'ESSR 2016, ACR 2025', 'Sagittal DP FS'),
      reprise('coronal DP FS', 'ESSR 2016, ACR 2025', 'Coronal DP FS'),
      reprise('axial DP FS', 'ESSR 2016, ACR 2025', 'Axial DP FS'),
      reprise('au moins un plan en T1', 'ESSR 2016, ACR 2025', 'Coronal T1'),
      ecartee('sagittal DP sans suppression de graisse', 'ESSR 2016', 'Dans la version idéale seulement : Lee 2011 et Gama 2026 ne la trouvent pas plus exacte que la DP FS pour les ménisques.'),
    ],
    selonLePatient: [
      reprise('coronal oblique dans l’axe du LCA', 'ESSR 2016', 'Coronal oblique T2 dans l’axe du LCA'),
      reprise('genou fléchi, LCA rompu, lésion de la rampe', 'Nonaka 2024, Yao 2024', 'Sagittal DP FS, genou fléchi'),
      ecartee('3D isotrope', 'Shakoor 2019, Goyal 2026', 'Équivalente au 2D pour les croisés (Shakoor 2019) : affaire de machine, pas de patient.'),
      ecartee('arthro-IRM, genou opéré', 'ACR 2025', 'Autre question que le traumatisme. Citée dans les pièges pour le ménisque suturé.'),
    ],
    causesVoisines: [
      reprise('luxation de la patella', 'ACR 2025', 'Axial DP FS'),
      reprise('tendons quadricipital et patellaire', 'ACR 2025', 'Sagittal DP FS'),
      reprise('fracture occulte', 'ACR 2025', 'Coronal T1'),
    ],
  },
  'IRM de l’épaule, coiffe des rotateurs': {
    pourTous: [
      reprise('coronal oblique DP FS', 'ESSR 2016', 'Coronal oblique DP FS'),
      reprise('sagittal oblique DP FS', 'ESSR 2016', 'Sagittal oblique DP FS'),
      reprise('axial DP FS', 'ESSR 2016', 'Axial DP FS'),
      reprise('sagittal oblique T1, jusqu’aux corps des muscles', 'ESSR 2016, HAS 2026', 'Sagittal oblique T1'),
      ecartee('coronal oblique T2', 'ESSR 2016', 'Dans la version idéale seulement : la HAS 2026 se contente d’un coronal, et aucune étude lue ne compare avec et sans.'),
    ],
    selonLePatient: [
      reprise('axial en écho de gradient', 'ESSR 2016', 'Axial T2* en écho de gradient'),
      ecartee('arthro-IRM', 'Liu 2020, Huang 2019', 'Pas de gain pour les ruptures partielles en première intention.'),
      ecartee('position ABER', 'Altmann 2023', 'Pas de gain démontré pour la coiffe.'),
    ],
    causesVoisines: [
      reprise('capsulite : récessus axillaire', 'Suh 2019', 'Coronal oblique DP FS'),
      reprise('capsulite : intervalle des rotateurs', 'Suh 2019', 'Sagittal oblique DP FS'),
      reprise('atteinte d’un nerf : muscle dénervé', 'ACR 2023', 'Sagittal oblique T1'),
      reprise('acromio-claviculaire, long biceps', 'ESSR 2016', 'Axial DP FS'),
    ],
  },
  'IRM et arthro-IRM de l’épaule, instabilité': {
    pourTous: [
      reprise('axial DP FS', 'ESSR 2016', 'Axial DP FS'),
      reprise('coronal oblique sensible au liquide', 'ESSR 2016', 'Coronal oblique T2 FS'),
      reprise('sagittal oblique sur la glène', 'ESSR 2016, Mendes 2026', 'Sagittal oblique T1'),
      reprise('arthro-IRM, T1 FS axial', 'ESSR 2016, Elbadry 2025', 'Axial T1 FS après injection'),
      reprise('arthro-IRM, T1 FS coronal', 'ESSR 2016, Elbadry 2025', 'Coronal oblique T1 FS après injection'),
    ],
    selonLePatient: [
      reprise('position ABER', 'Tian 2013, Altmann 2023', 'ABER T1 FS'),
      ecartee('3D osseuse pour la perte de glène', 'Mendes 2026, Ajuied 2018', 'Dans la version idéale, avant une opération : c’est là que la mesure compte.'),
      ecartee('scanner avant une butée', 'Alentorn-Geli 2026', 'Ce n’est pas une séquence d’IRM.'),
    ],
    causesVoisines: [
      reprise('rupture de la coiffe après 40 ans', 'Alentorn-Geli 2026', 'Coronal oblique T2 FS'),
      reprise('lésion postérieure du labrum', 'Hurley 2025', 'Axial DP FS'),
    ],
  },
  'IRM du poignet, scaphoïde, ligaments et TFCC': {
    pourTous: [
      reprise('coronal T1', 'ESSR 2016, Kanavaki 2016', 'Coronal T1'),
      reprise('coronal DP FS ou STIR', 'ESSR 2016, Kanavaki 2016', 'Coronal DP FS'),
      reprise('axial DP FS', 'ESSR 2016', 'Axial DP FS'),
      reprise('sagittal', 'ESSR 2016', 'Sagittal DP FS'),
      ecartee('coronal 3D fin', 'ESSR 2016, Banjar 2021', 'Dans la version idéale : ACR 2022 juge les quatre séquences de base suffisantes pour la plupart des indications.'),
    ],
    selonLePatient: [
      reprise('arthro-IRM, TFCC ou scapho-lunaire non tranché', 'Hafezi-Nejad 2016, Huflage 2021', 'Coronal T1 FS après injection'),
      ecartee('T1 FS injecté, pseudarthrose du scaphoïde', 'Dietrich 2026', 'Autre question que le traumatisme récent. Signalée dans les pièges.'),
      ecartee('coupes dans l’axe du scaphoïde', 'Dietrich 2026', 'Accord d’experts qui porte surtout sur le scanner.'),
    ],
    causesVoisines: [
      reprise('fracture d’un autre os du carpe ou du radius', 'Beg 2025', 'Coronal DP FS'),
      reprise('extenseur ulnaire du carpe', 'ESSR 2016', 'Axial DP FS'),
    ],
  },
  'IRM de la hanche, conflit, labrum et ostéonécrose': {
    pourTous: [
      reprise('coronal STIR de tout le bassin', 'ESSR 2016, Castro 2021, Ross 2019', 'Coronal STIR, bassin entier'),
      reprise('coronal T1', 'ESSR 2016, Ross 2019', 'Coronal T1, bassin entier'),
      reprise('coronal DP FS, petit champ', 'ESSR 2016, Castro 2021', 'Coronal DP FS, petit champ'),
      reprise('sagittal DP FS, petit champ', 'ESSR 2016', 'Sagittal DP FS, petit champ'),
      reprise('axial oblique dans l’axe du col', 'ESSR 2016', 'Axial oblique DP FS, petit champ'),
    ],
    selonLePatient: [
      reprise('coupes radiaires, conflit', 'Castro 2021', 'Coupes radiaires DP autour du col'),
      reprise('torsion fémorale, conflit', 'Castro 2021', 'Axial rapide hanches et genoux, torsion fémorale'),
      ecartee('arthro-IRM', 'Huang 2023, Zhang 2022', 'À 3 T, l’IRM simple fait presque aussi bien. À 1,5 T, signalée dans les pièges.'),
    ],
    causesVoisines: [
      reprise('fracture du bassin ou du sacrum', 'Ross 2019', 'Coronal STIR, bassin entier'),
      reprise('pubalgie associée au conflit', 'Varada 2020', 'Coronal STIR, bassin entier'),
      reprise('hanche opposée', 'ESSR 2016', 'Coronal T1, bassin entier'),
    ],
  },
  'IRM de la cheville, entorse et lésion du dôme talien': {
    pourTous: [
      reprise('axial DP FS', 'ESSR 2016', 'Axial DP FS'),
      reprise('coronal DP FS', 'ESSR 2016', 'Coronal DP FS'),
      reprise('sagittal STIR', 'ESSR 2016', 'Sagittal STIR'),
      reprise('coronal T1', 'ESSR 2016', 'Coronal T1'),
      ecartee('axial DP sans suppression de graisse', 'ESSR 2016', 'Dans la version idéale : Jungmann 2023 ne le demande que si un ligament latéral est lésé.'),
      ecartee('sagittal T1', 'ESSR 2016', 'Le coronal T1 montre déjà l’os. Aucune étude lue n’en demande deux.'),
      ecartee('coronal oblique à 45°', 'ESSR 2016', 'Pas pour tous : il sert au ligament calcanéo-fibulaire. Proposé si la cheville est instable.'),
    ],
    selonLePatient: [
      reprise('oblique dans le plan de la syndesmose', 'Kim 2017', 'Axial oblique à 45° dans le plan de la syndesmose'),
      reprise('coronal oblique, ligament calcanéo-fibulaire', 'ESSR 2016, Park 2015', 'Coronal oblique DP FS ou T2 FS'),
      ecartee('oblique dans l’axe du talo-fibulaire antérieur', 'Kim 2012', 'Dans la version idéale : c’est l’inclinaison donnée au deuxième axial.'),
      ecartee('injection', 'Zubler 2017', 'Gain faible à la cheville et au pied.'),
    ],
    causesVoisines: [
      reprise('entorse médio-tarsienne (Chopart)', 'Walter 2018', 'Sagittal STIR'),
      reprise('tendons fibulaires', 'ESSR 2016', 'Axial DP FS'),
    ],
  },
  'IRM lombaire, lomboradiculalgie': {
    pourTous: [
      reprise('sagittal T2', 'ACR 2023, ESSR 2016', 'Sagittal T2 Dixon'),
      reprise('sagittal T1', 'ACR 2023, ESSR 2016', 'Sagittal T1'),
      reprise('axial T2', 'ACR 2023, ESSR 2016', 'Axial T2'),
      reprise('coronal STIR', 'ESSR 2016, Gupta 2015, Kajdi 2025', 'Coronal STIR, grand champ'),
      reprise('sagittal STIR, ou image eau du T2 Dixon', 'ESSR 2016', 'Sagittal T2 Dixon'),
    ],
    selonLePatient: [
      reprise('T1 injecté : dos opéré, infection, tumeur', 'ACR 2023, Passavanti 2020', 'Axial T1, puis T1 FS axial et sagittal après injection'),
      ecartee('3D ou coronale sur les racines', 'Lee 2020', 'Étude faite dans la scoliose (46 patients). Le coronal STIR, fait pour tous, montre déjà les racines dans ce plan (Kajdi 2025).'),
    ],
    causesVoisines: [
      reprise('fracture du sacrum', 'Graul 2021, Gupta 2015', 'Coronal STIR, grand champ'),
      reprise('sacro-iliite', 'Gupta 2015', 'Coronal STIR, grand champ'),
      reprise('racines soudées', 'Kajdi 2025', 'Coronal STIR, grand champ'),
    ],
  },
  'IRM des sacro-iliaques, spondyloarthrite axiale': {
    pourTous: [
      reprise('semi-coronal T1', 'Lambert 2024', 'Semi-coronal T1'),
      reprise('semi-coronal STIR', 'Lambert 2024', 'Semi-coronal STIR'),
      reprise('semi-axial STIR', 'Lambert 2024', 'Semi-axial STIR'),
      reprise('T1 fin sensible aux érosions', 'Lambert 2024, Krabbe 2024', 'Semi-coronal T1 3D en coupes fines'),
    ],
    selonLePatient: [
      ecartee('rachis entier', 'Bray 2019', 'Hors du consensus de 2024, et aucune étude lue ne dit ce qu’il apporte au premier diagnostic.'),
      ecartee('injection', 'Lambert 2024, Sung 2017', 'N’ajoute presque rien. Gardée pour une infection, signalée dans les pièges.'),
    ],
    causesVoisines: [
      reprise('ostéite du pubis, hanche, insertions du bassin', 'Lambert 2024', 'Semi-axial STIR'),
      reprise('fracture du sacrum', 'ESSR 2016', 'Semi-coronal STIR'),
      reprise('arthrose et variantes', 'Lambert 2024', 'Semi-coronal T1 3D en coupes fines'),
    ],
  },
  'IRM du pied diabétique, ostéite et pied de Charcot': {
    pourTous: [
      reprise('T1 sans suppression de graisse, sagittal', 'ACR 2025, Johnson 2009', 'Sagittal T1'),
      reprise('T1 sans suppression de graisse, deuxième plan', 'ACR 2025, Johnson 2009', 'Petit axe T1'),
      reprise('STIR sagittal', 'ACR 2025, ESSR 2016', 'Sagittal STIR'),
      reprise('sensible au liquide, petit axe', 'ACR 2025, ESSR 2016', 'Petit axe T2 FS ou STIR'),
      ecartee('sensible au liquide, grand axe', 'ACR 2025', 'Dans la version idéale : deux plans sensibles au liquide sont déjà faits.'),
    ],
    selonLePatient: [
      reprise('T1 FS injecté : abcès, nécrose', 'ACR 2025', 'T1 FS après injection, sagittal et petit axe'),
      ecartee('diffusion et perfusion, ostéite ou Charcot', 'Wudhikulprapan 2024, Diez 2020', 'Pas de consensus, et l’imagerie nucléaire fait mieux sur cette question.'),
    ],
    causesVoisines: [
      reprise('pied de Charcot', 'Wukich 2024', 'Sagittal T1'),
      reprise('abcès, ténosynovite', 'ACR 2025', 'Petit axe T2 FS ou STIR'),
    ],
  },
  'IRM d’une masse des parties molles': {
    pourTous: [
      reprise('grand axe STIR ou Dixon', 'Noebauer-Huhmann 2024', 'Grand axe STIR ou T2 FS'),
      reprise('grand axe T1', 'Noebauer-Huhmann 2024', 'Grand axe T1'),
      reprise('axial T1 fin', 'Noebauer-Huhmann 2024', 'Axial T1'),
      reprise('axial T2, avec et sans la graisse', 'Noebauer-Huhmann 2024', 'Axial T2 Dixon'),
      reprise('T1 FS après injection', 'Noebauer-Huhmann 2024, ACR 2025', 'T1 FS après injection, axial et grand axe'),
    ],
    selonLePatient: [
      reprise('diffusion', 'Noebauer-Huhmann 2024, Dodin 2021', 'Axial diffusion'),
      reprise('séquence dynamique', 'Noebauer-Huhmann 2024, Dodin 2021', 'Axial T1 dynamique pendant l’injection'),
      ecartee('écho de gradient, sang ou calcification', 'ACR 2025', 'Le T1 reconnaît le sang, la radiographie et le scanner les calcifications.'),
    ],
    causesVoisines: [
      reprise('hématome', 'ACR 2025', 'Axial T1'),
      reprise('kyste ou bourse', 'ACR 2025', 'T1 FS après injection, axial et grand axe'),
    ],
  },
  'IRM du coude, tendons, ligaments et nerf ulnaire': {
    pourTous: [
      reprise('coronal DP FS', 'ESSR 2016, ACR 2026', 'Coronal DP FS'),
      reprise('axial DP FS', 'ESSR 2016, ACR 2026', 'Axial DP FS ou T2 FS'),
      reprise('sagittal DP FS', 'ESSR 2016, ACR 2026', 'Sagittal DP FS ou T2 FS'),
      reprise('coronal T1', 'ESSR 2016', 'Coronal T1'),
      reprise('axial DP ou T1, jusqu’à la tubérosité du radius', 'ESSR 2016, ACR 2026', 'Axial T1 ou DP'),
    ],
    selonLePatient: [
      reprise('position FABS, biceps distal', 'Tiegs-Heiden 2021, Schenkels 2020', 'FABS STIR ou T2 FS'),
      reprise('arthro-IRM', 'ACR 2022, ACR 2026', 'Coronal T1 FS (arthro)'),
      ecartee('coronal 3D ou écho de gradient', 'ESSR 2016', 'En option dans ESSR 2016, sans étude lue qui en montre le gain.'),
      ecartee('coude en contrainte, lanceur', 'Lund 2021', 'Une étude de 44 personnes, et un matériel que peu de centres ont.'),
      ecartee('coude fléchi, nerf ulnaire qui se luxe', 'ACR 2026', 'Cité sans étude, pour une question que l’échographie dynamique peut trancher.'),
    ],
    causesVoisines: [
      reprise('nerf ulnaire', 'Kim 2022', 'Axial DP FS ou T2 FS'),
      reprise('fracture de fatigue', 'ACR 2022', 'Coronal T1'),
      reprise('corps libres', 'ACR 2026', 'Sagittal DP FS ou T2 FS'),
      ecartee('nerf radial dans son tunnel', 'ACR 2026', 'Aucune source lue ne dit quelle séquence le montre. L’axial DP FS couvre la zone.'),
    ],
  },
  'IRM des doigts et du pouce, traumatisme': {
    pourTous: [
      reprise('coronal DP FS', 'ACR 2023, Lee 2023', 'Coronal DP FS ou T2 FS'),
      reprise('axial DP FS ou T2 FS', 'ACR 2023, Lee 2023', 'Axial DP FS ou T2 FS'),
      reprise('sagittal DP FS ou T2 FS', 'ACR 2023, Lee 2023', 'Sagittal DP FS ou T2 FS'),
      reprise('T1 dans un plan long', 'ACR 2023, Lee 2023', 'Coronal T1'),
      reprise('axial T1', 'ACR 2023, Lee 2023', 'Axial T1 ou DP'),
    ],
    selonLePatient: [
      reprise('doigt fléchi, poulie', 'ACR 2023, Bayer 2015', 'Sagittal DP FS, doigt fléchi'),
      ecartee('arthro-IRM', 'ACR 2023', 'Citée sans étude, pour de très petites articulations.'),
    ],
    causesVoisines: [
      reprise('bandelette sagittale de l’extenseur', 'Vicentini 2026', 'Axial DP FS ou T2 FS'),
      reprise('arrachement osseux', 'ACR 2023', 'Coronal T1'),
    ],
  },
  'IRM des mains, rhumatisme inflammatoire débutant': {
    pourTous: [
      reprise('coronal T1', 'Kirchgesner 2022', 'Coronal T1'),
      reprise('coronal T2 FS, Dixon de préférence', 'Kirchgesner 2022, Boeren 2023', 'Coronal T2 Dixon ou 3D DP Dixon'),
      reprise('axial T2 Dixon', 'Boeren 2023', 'Axial T2 Dixon ou 3D DP Dixon'),
      ecartee('axial T1', 'Kirchgesner 2022', 'Demandé par l’OMERACT pour compter un score en essai. Ici, l’image graisse du Dixon axial le remplace (Pawlus 2026).'),
      ecartee('T1 injecté dans deux plans', 'Kirchgesner 2022', 'Même raison : règle faite pour les essais. Boeren 2023 et Frenken 2022 s’en passent, sauf doute.'),
    ],
    selonLePatient: [
      reprise('T1 FS injecté', 'Frenken 2022, Dion 2023', 'T1 FS après injection, coronal et axial'),
      reprise('STIR', 'Kirchgesner 2022, Frenken 2022', 'Coronal STIR'),
      ecartee('avant-pieds', 'Boer 2020', 'Ajouter les pieds n’améliore pas la prédiction : même sensibilité, spécificité un peu plus basse.'),
    ],
    causesVoisines: [
      reprise('rhumatisme psoriasique, arthrose érosive', 'Kirchgesner 2022', 'Coronal T1'),
    ],
  },
  'IRM cervicale, névralgie cervico-brachiale': {
    pourTous: [
      reprise('sagittal T2', 'ACR 2023, ESSR 2016', 'Sagittal T2'),
      reprise('sagittal T1', 'ACR 2023, ESSR 2016', 'Sagittal T1'),
      reprise('axial T2', 'ACR 2023, ESSR 2016', 'Axial T2'),
      reprise('coupes obliques des foramens', 'Park 2015, Freund 2019, Barnaure 2022', 'Sagittal oblique T2 ou 3D T2'),
      reprise('coronal STIR, jusqu’au plexus', 'ESSR 2016, Shetty 2025', 'Coronal STIR, grand champ'),
      ecartee('sagittal STIR', 'ESSR 2016', 'Seulement si fièvre, cancer, traumatisme ou douleur de nuit : aucune étude lue ne montre son gain dans une névralgie simple.'),
    ],
    selonLePatient: [
      reprise('sagittal STIR', 'ESSR 2016', 'Sagittal STIR'),
      ecartee('axial T2*, hernie molle ou ostéophyte', 'ACR 2023', 'Dans la version idéale, qui pose justement cette question.'),
      ecartee('injection : cancer, infection, dos opéré', 'ACR 2023', 'Autre question que la névralgie. Suivre le protocole de l’infection ou de la tumeur.'),
    ],
    causesVoisines: [
      reprise('plexus brachial et sommet du poumon', 'ACR 2023', 'Coronal STIR, grand champ'),
      reprise('épaule', 'Shetty 2025', 'Coronal STIR, grand champ'),
      reprise('hernie T1-T2', 'ACR 2023', 'Sagittal T2'),
    ],
  },
  'IRM du rachis, suspicion de spondylodiscite': {
    pourTous: [
      reprise('sagittal STIR du rachis entier', 'Schulz 2026, Cox 2018', 'Sagittal STIR, rachis entier'),
      reprise('sagittal T1', 'ACR 2023', 'Sagittal T1'),
      reprise('axial T2 sur le niveau atteint', 'ACR 2023', 'Axial T2 ou T2 FS'),
      reprise('T1 FS injecté, sagittal et axial', 'Ortiz 2021, ACR 2023', 'T1 FS après injection, sagittal et axial'),
      ecartee('sagittal T2', 'ACR 2023', 'Dans la version idéale : le STIR sagittal et l’axial T2 montrent déjà le liquide et la moelle.'),
    ],
    selonLePatient: [
      reprise('diffusion, Modic 1 possible', 'ACR 2023, Rajasekaran 2026', 'Sagittal diffusion'),
      reprise('coronal STIR, psoas', 'ESSR 2016', 'Coronal STIR'),
    ],
    causesVoisines: [
      reprise('Modic de type 1', 'Rajasekaran 2026', 'Sagittal diffusion'),
      reprise('deuxième foyer à distance', 'Schulz 2026', 'Sagittal STIR, rachis entier'),
      reprise('arthrite d’une articulaire postérieure', 'ACR 2023', 'Axial T2 ou T2 FS'),
    ],
  },
  'IRM du bassin, pubalgie du sportif': {
    pourTous: [
      reprise('axial oblique DP FS, plan de la symphyse', 'Ducouret 2018, Bisciotti 2024', 'Axial oblique DP FS'),
      reprise('coronal T1', 'ESSR 2016, Ducouret 2018, Bisciotti 2024', 'Coronal T1'),
      reprise('sagittal DP FS', 'Ducouret 2018', 'Sagittal DP FS ou STIR'),
      reprise('coronal STIR de tout le bassin', 'ESSR 2016, Bisciotti 2024', 'Coronal STIR ou DP FS, bassin entier'),
      reprise('axial T1 en Valsalva', 'Ducouret 2018', 'Axial T1, au repos puis en Valsalva'),
      ecartee('axial T2 FS du bassin', 'ESSR 2016', 'Dans la version idéale : l’oblique et le coronal STIR montrent déjà l’œdème.'),
    ],
    selonLePatient: [
      reprise('T1 FS injecté avant d’opérer les adducteurs', 'Ducouret 2018', 'Coronal T1 FS après injection'),
      ecartee('coronal oblique, petit champ', 'Bisciotti 2024', 'Cité sans chiffre. L’axial oblique et le sagittal montrent la même attache.'),
    ],
    causesVoisines: [
      reprise('hanche : conflit, labrum', 'Hölmich 2026', 'Coronal STIR ou DP FS, bassin entier'),
      reprise('fracture de fatigue', 'Hölmich 2026', 'Coronal STIR ou DP FS, bassin entier'),
    ],
  },
  'IRM d’une tumeur osseuse': {
    pourTous: [
      reprise('grand axe T1, os entier', 'ACR 2025, Barnett 2020', 'Grand axe T1, os entier'),
      reprise('grand axe STIR', 'ACR 2025', 'Grand axe STIR, os entier'),
      reprise('axial T2 FS', 'ACR 2025', 'Axial T2 FS ou STIR'),
      reprise('axial T1', 'ACR 2025', 'Axial T1'),
      ecartee('T1 FS injecté', 'ACR 2025', 'Le texte dit « souvent utile », pas obligatoire. Proposé seulement si la réponse change la suite.'),
    ],
    selonLePatient: [
      reprise('T1 FS injecté', 'ACR 2025', 'T1 FS après injection, axial et grand axe'),
      reprise('phase et opposition de phase', 'ACR 2025, Kenneally 2015', 'Grand axe T1 en phase et en opposition de phase'),
      reprise('diffusion', 'ACR 2025, Amin 2016', 'Axial diffusion'),
    ],
    causesVoisines: [
      reprise('fracture de fatigue', 'ACR 2025', 'Grand axe T1, os entier'),
      reprise('deuxième lésion dans le même os', 'Barnett 2020', 'Grand axe STIR, os entier'),
    ],
  },
  'IRM de cuisse ou de mollet, lésion musculaire': {
    pourTous: [
      reprise('vue large des deux côtés, sensible au liquide', 'ESSR 2016', 'Coronal STIR ou T2 FS, deux côtés'),
      reprise('axial DP FS du côté atteint', 'ESSR 2016, Pollock 2016', 'Axial DP FS ou T2 FS'),
      reprise('axial T1', 'ESSR 2016', 'Axial T1'),
      ecartee('long axe DP FS fin, dans l’axe du tendon', 'ESSR 2016', 'Dans la version idéale, quand le tendon est touché. Le coronal STIR donne déjà la longueur de la lésion.'),
      ecartee('axial en écho de gradient', 'ESSR 2016', 'La fiche ne dit pas pourquoi, et aucune étude lue ne la valide.'),
    ],
    selonLePatient: [
      reprise('deuxième long axe, désinsertion', 'ESSR 2016, Lefèvre 2026', 'Sagittal STIR ou T2 FS'),
    ],
    causesVoisines: [
      reprise('tendon arraché pris pour un claquage', 'Lefèvre 2026', 'Coronal STIR ou T2 FS, deux côtés'),
      ecartee('nerf sciatique, dos, phlébite', 'ESSR 2016', 'Aucune source lue ne propose de séquence : c’est l’examen clinique qui oriente.'),
    ],
  },
  'IRM d’une prothèse de hanche douloureuse': {
    pourTous: [
      reprise('coronal STIR antimétal', 'Albano 2024, Busch 2022', 'Coronal STIR antimétal'),
      reprise('axial T2 sans suppression de graisse', 'Albano 2024', 'Axial T2'),
      reprise('coronal T1', 'Albano 2024', 'Coronal T1'),
      reprise('axial T1', 'Albano 2024, Busch 2022', 'Axial T1'),
      ecartee('axial STIR', 'Busch 2022', 'Une seule étude. Le coronal STIR repère déjà 15 infections sur 16 (Bouvier 2026).'),
      ecartee('sagittal T2', 'Albano 2024', 'Dans la version idéale, avant une reprise chirurgicale.'),
    ],
    selonLePatient: [
      reprise('injection, masse ou abcès', 'Albano 2024', 'Axial T1 après injection'),
      ecartee('SEMAC ou MAVRIC', 'Khodarahmi 2023', 'Ce n’est pas une séquence de plus : c’est le module antimétal, demandé dans la préparation.'),
    ],
    causesVoisines: [
      reprise('tendons fessiers', 'Marth 2027, Bäcker 2020', 'Axial T1'),
      reprise('fracture', 'Albano 2024', 'Coronal STIR antimétal'),
    ],
  },
  'IRM de l’avant-pied, métatarsalgie': {
    pourTous: [
      reprise('petit axe T1, à plat ventre', 'ESSR 2016, Weishaupt 2003, Zanetti 1997', 'Petit axe T1'),
      reprise('petit axe DP FS ou T2 FS', 'ESSR 2016, Zanetti 1997', 'Petit axe DP FS ou T2 FS'),
      reprise('sagittal STIR', 'ESSR 2016', 'Sagittal T2 FS ou DP FS'),
      reprise('grand axe T1', 'ESSR 2016', 'Grand axe T1'),
      ecartee('grand axe DP FS', 'ESSR 2016', 'Dans la version idéale : deux plans sensibles au liquide sont déjà faits.'),
      ecartee('sagittal T1', 'ESSR 2016', 'Le T1 est déjà fait dans deux plans.'),
    ],
    selonLePatient: [
      reprise('sagittal fin, orteil en extension', 'Giuliani 2024', 'Sagittal T2, orteil en extension'),
      reprise('injection', 'Dinoá 2016, Terk 1993', 'Petit axe T1 FS après injection'),
    ],
    causesVoisines: [
      reprise('plaque plantaire qui imite un névrome', 'Albright 2022', 'Sagittal T2 FS ou DP FS'),
      reprise('bursite', 'Zanetti 1997', 'Petit axe DP FS ou T2 FS'),
      reprise('fracture de fatigue', 'ESSR 2016', 'Grand axe T1'),
    ],
  },
};

const releveDe = (titre) => (RELEVES[titre] ? { ...RELEVES[titre], lues: LUES[titre] || [] } : null);

module.exports = { releveDe };
