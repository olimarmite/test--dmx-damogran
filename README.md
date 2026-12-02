# Damogran

Petite console web pour piloter des spots RGB en Art-Net (dimmer + couleur), à la place de MagicQ.
Python standard, sans dépendance.

## Démarrage (Windows, sans droits admin)

Rien à installer.

1. Récupérer le dossier sur le PC et l'extraire (clic droit > *Extraire tout* : ne pas lancer depuis l'intérieur du ZIP).
2. **Couper la sortie Art-Net de MagicQ** vers les projecteurs (ou fermer MagicQ), sinon les deux logiciels se battent.
3. Double-cliquer sur `Lancer.bat` : une fenêtre noire s'ouvre (la laisser ouverte) et le navigateur s'ouvre sur http://localhost:8080.
   Le lanceur utilise [uv](https://docs.astral.sh/uv/) : au premier lancement (avec Internet), il installe uv et
   un Python dans un dossier `uv\` à côté, sans installation système ni droits admin. Ensuite ça démarre directement.
   Pour un PC sans Internet : prendre un ZIP qui contient déjà un dossier `python\` (Python portable), le lanceur s'en sert.
   Pour piloter depuis un téléphone, voir « Télécommande téléphone » plus bas.

**Linux (et macOS)** : `./Lancer.sh` (utilise uv s'il est installé, sinon `python3` 3.8+). Rien d'autre à installer.
Sous Linux, le port Art-Net 6454 n'a pas besoin de droits admin ; si un pare-feu est actif, autoriser l'UDP 6454 et le port web (8080).

## Projecteurs, modèles et groupes (Réglages)

- **Projecteurs** : la liste (nom, univers, adresse), le plan de la scène et la fiche du projecteur choisi.
  Coche un ou plusieurs projecteurs (cases, groupes, ou Maj + clic sur le plan) : la fiche change leur groupe, leur modèle,
  leur univers, leur première adresse. Sur le plan, on **glisse** les spots (grille de 40, guides d'alignement).
  **Tester** envoie des valeurs aux canaux de la sélection (le test s'arrête tout seul), **Identifier** fait clignoter,
  **Réassigner les adresses** renumérote seulement la sélection (ordre au choix, aperçu avant/après, « prochaine adresse
  libre »). Un bandeau d'alerte signale les projecteurs dont les canaux se chevauchent, avec **Corriger**.
  Rien n'est envoyé au moteur avant **Enregistrer**.
- **Ajouter** : un modèle du show (ou **+ Autre modèle…** : le choisir dans la bibliothèque ou le créer sans quitter l'ajout ;
  modèle et projecteurs s'enregistrent ensemble), ou **Sur le réseau** : nodes Art-Net (ArtPoll) et projecteurs RDM (adresse, mode, ordre
  des canaux ; un ordre « deviné » est à vérifier avec Identifier). MagicQ doit être fermé pendant la recherche.
- **Modèles** : un modèle = les canaux d'un type de projecteur (D dimmer, R G B, L lime, W blanc, A ambre, U UV, – vide :
  strobe, zoom… laissés à zéro). Un seul éditeur de canaux, partout : une carte par canal dans l'ordre du projecteur,
  glisser pour déplacer, clic pour changer le type, **+ Canal** pour en ajouter (chaque type expliqué en clair).
  Tous les projecteurs d'un modèle changent avec lui. **Nouveau modèle** :
  - **Bibliothèque** (Open Fixture Library, 646 projecteurs, embarquée : pas besoin d'Internet) : recherche par marque
    ou modèle, tolérante aux accents et fautes de frappe, filtres nombre de canaux et type, flèches + Entrée ; chaque
    mode affiché avec ses canaux nommés, le bon mode proposé d'office. Gradateurs, barres de pixels et matrices compris.
  - **Partir de zéro** (départs courants : RVB, Dimmer + RVB…) ou **Copier un modèle**.
  Pour un modèle fait à la main, le panneau **Bibliothèque** propose les modèles qui ont les mêmes canaux (puis ceux
  à un canal près) ; **Lier** affiche le nom de chaque canal sans rien changer d'autre. Un projecteur trouvé en RDM
  est reconnu dans la bibliothèque quand elle connaît ses identifiants. Les blancs se calculent avec les LED présentes,
  même sans bleu (ex. D,L,W,G,R,U) : jamais de noir.
- Les groupes servent à cocher d'un clic (barre au-dessus des spots et du plan). **Gérer** (dans la fiche) les renomme ou les supprime.

## Avant de couper MagicQ, relever dans MagicQ

- **Patch** : pour chaque spot, univers, adresse DMX et mode/ordre des canaux.
- **Setup > View DMX I/O** : quel univers Art-Net correspond à chaque univers MagicQ, et l'IP/broadcast de sortie.
- La carte réseau du PC (`ipconfig`) : souvent 2.x.x.x ou 10.x.x.x en Art-Net.

Puis dans Damogran → **Réglages** : IP de destination, carte réseau, et la liste des projecteurs.
**Identifier** fait clignoter un spot, **Tester** envoie des valeurs à ses canaux ; le **testeur de canal** (Réseau Art-Net) cherche un spot à l'aveugle.

## Utilisation

Pensé pour quelqu'un qui n'y connaît rien en lumière : on coche des spots, puis on choisit ce qu'ils font.

- **Spots** : une carte par spot, avec sa vraie couleur en grand, son état en mots (« blanc chaud, 80 % ») et ses petits
  faders (luminosité, rouge, vert, bleu, lime). Les faders d'une carte ne règlent que ce spot.
  Toucher le haut de la carte le **coche** (bandeau ambre et coche) ; la barre « N spots cochés » dit toujours qui est coché.
- **Pour les spots cochés** (panneau à droite, ou bouton « Régler ↓ » sur téléphone) : la luminosité, puis trois sections
  qu'on peut plier (l'état est gardé) : **Couleur** (carré saturation / luminosité, curseur de teinte, code hexadécimal,
  couleurs de base et récentes), **Blanc** (chaud / neutre / froid, de 2700 à 6500 K, correction vert / rose) et **Faders**
  (canaux un par un). « Faire clignoter » repère les spots dans la salle. Sans spot coché, le panneau est grisé.
- **Plan de scène** : les mêmes spots, à leur place dans la salle (lointain en haut, public en bas, jardin à gauche,
  cour à droite). Leur place se règle dans Réglages > Projecteurs. Les groupes cochent plusieurs spots d'un clic.
- **Bande régie** (en haut, toujours visible sur ordinateur) : tout ce qui sert pendant le spectacle. « En scène » dit ce
  qui est allumé ; **GO** lance l'ambiance suivante (barre d'espace) ; « + Enregistrer l'ambiance » garde la lumière telle
  quelle ; **Lumière générale**, **Blackout**, la durée de transition et les effets sont juste à côté.
  Sur téléphone, cette régie a sa propre page **Ambiances** (celle qui s'ouvre en premier) : GO en grand, la liste
  des ambiances, lumière générale et blackout ; l'onglet **Spots** ne montre que les spots.
  Transition et effet sont deux menus déroulants. Sur téléphone, les cartes n'ont que le fader de luminosité (les canaux un par un restent dans le panneau des spots cochés).
- Raccourcis : Espace = GO, 1 à 9 = ambiance, B = blackout, Échap = tout décocher (désactivables dans Réglages > Clavier).

### Les blancs et le lime

Les blancs sont calculés à partir de la couleur de chaque LED (rouge, vert, bleu, lime) dans l'espace colorimétrique
CIE : pour une température donnée, Damogran cherche le mélange qui tombe sur ce blanc avec le plus de lumière possible,
en utilisant le lime. Les caractéristiques des LED sont des valeurs typiques, pas des mesures des ColorSource :
si un blanc tire vers le rose ou le vert, la correction « plus vert / plus rose » sert à l'ajuster à l'œil.
Les aperçus à l'écran utilisent le même modèle, à partir des valeurs réellement envoyées aux LED.

## Ambiances (mémoires)

- Régler les spots, puis **+ Enregistrer l'ambiance actuelle** et donner un nom.
- Toucher une ambiance (ou touches **1** à **9**) pour la rappeler, avec la **transition** choisie (aucune, 2, 5 ou 10 s).
  **GO** enchaîne sur la suivante.
- **⋯** sur une ambiance : renommer, remplacer par la lumière actuelle, supprimer.
- Toucher un réglage après un rappel marque l'ambiance « modifiée à la main » (et interrompt une transition en cours).
- Lumière générale et Blackout restent indépendants des ambiances. Les ambiances sont gardées dans `state.json`.

## Effets

Trois effets, un à la fois, avec un réglage de vitesse : **Chase** (un spot après l'autre, avec sa couleur),
**C'est la fête** (arc-en-ciel qui tourne) et **Applaudissements** (blanc chaud qui scintille, pour les saluts).
Un effet remplace le plateau tant qu'il tourne ; **Stop** ou le rappel d'une mémoire y met fin.
Master et Blackout restent actifs. Sur la console, un fader peut lancer un effet (au-delà de la moitié) ou régler la vitesse.

## Télécommande téléphone (même en 4G/5G)

Le téléphone pilote Damogran en direct (pair à pair, WebRTC), sans être sur le réseau de la salle.

**Une seule fois : mettre en ligne la page télécommande.** C'est le petit fichier `remote/index.html`, une page statique
(elle ne contient pas l'interface : le téléphone la reçoit du PC, toujours à jour).
- GitHub Pages (gratuit, déjà prévu dans ce dépôt) : *Settings > Pages > Source : GitHub Actions*, une seule fois. Le workflow
  `.github/workflows/pages.yml` publie `remote/` à chaque changement, à `https://<compte>.github.io/<dépôt>/`.
- Cloudflare (gratuit) : tableau de bord > *Workers & Pages* > *Create* > *Pages* > *Upload assets*, un nom de projet
  (par ex. `damogran-salle`), glisser le dossier `remote`, *Deploy*. L'adresse est du type `https://damogran-salle.pages.dev/`.
- Ou n'importe quel hébergement statique (Netlify Drop : glisser le dossier `remote` sur https://app.netlify.com/drop).

**Sans hébergement : « Lien autonome ».** Dans *Réglages > Téléphone*, choisir *Lien autonome* : le petit client
(`remote/mini.html`) est dans le lien lui-même (`data:text/html,…#p=…&k=…`), rien à mettre en ligne. Pas de QR code dans ce mode :
l'appareil photo d'un téléphone (iPhone : « aucune donnée utilisable ») n'ouvre pas une adresse `data:`. *Copier le lien*,
l'envoyer au téléphone (message, AirDrop…) et le coller dans la barre d'adresse du navigateur. Pour scanner un QR code,
utiliser la page hébergée.

**Sur le téléphone**, l'interface est faite pour le pouce : Blackout et Lumière générale toujours en bas (la lumière
générale ne bouge qu'en la glissant de côté, jamais d'un simple toucher), onglets Ambiances, Spots, Plan, Outils en dessous.
Un toucher coche un spot ; les spots cochés se règlent dans un tiroir fixe (Couleur, Blanc, Faders) : rien de ce qui
défile ne change la lumière. **Outils** : repérer un spot (il clignote) ou tester ses canaux ; le reste se règle sur le PC.
L'état est poussé en direct : ce qui change sur le PC s'affiche sur le téléphone en une fraction de seconde, et inversement.

**Si le téléphone ne se connecte pas en 5G.** La page du téléphone affiche *Salle … · relais : … · liaison : … · candidats : host v4:N v6:N · srflx … · relay …* (v4 / v6 : famille d'adresse ; mdns : adresse masquée par le navigateur). La ligne donne aussi l'état de la négociation : *collecte*, candidats *reçus de l'autre côté*, *paires* testées (waiting / in-progress / succeeded / failed) et tests envoyés / réponses. Le PC affiche les siens sous l'état de la télécommande : sans `v6` côté PC, pas de liaison directe en IPv6.
*Relais connecté* et *liaison : checking* qui ne passe pas : la liaison directe est bloquée par le réseau mobile. *relay 0* confirme qu'aucun
serveur TURN n'est joignable. Il faut alors un serveur TURN à identifiants fixes (par ex. un compte gratuit Metered « Open Relay », adresse
`turn:…:443?transport=tcp` ou `turns:…:443`), à saisir dans *Réglages > Téléphone > Avancé*. Les identifiants entrent dans le lien et le QR code
(qui voit le QR code a le login TURN) : régénérer et rescanner le QR code après le changement. Le « Lien autonome » ne transporte pas de TURN.
Cloudflare Realtime TURN ne convient pas tel quel : ses identifiants sont à durée limitée, générés par un serveur.

**Au spectacle :** dans Damogran sur le PC, *Réglages > Téléphone* : coller l'adresse de la page (mode hébergé), *Activer*,
scanner le QR code. Le téléphone ouvre directement la page **Ambiances**. Le code reste le même d'une fois sur l'autre
(le téléphone le garde : pas besoin de rescanner) ; *Nouveau code* déconnecte les téléphones et invalide l'ancien.

À savoir :
- le PC doit avoir Internet (en plus du réseau des projecteurs), et l'onglet Damogran doit rester ouvert dessus
  (en arrière-plan, ça va) : c'est lui qui relaie les commandes au programme ;
- la mise en relation passe par le relais public gratuit de PeerJS ; ensuite les commandes vont directement du
  téléphone au PC, chiffrées. Si un réseau bloque le direct, elles passent par un relais TURN de PeerJS (toujours chiffrées) ;
- le QR code donne la main sur la lumière : ne le montrer qu'aux gens de confiance.

## Console MagicQ / Mini Connect

Les faders de la Mini Connect ne sont lisibles que par MagicQ. MagicQ sert donc de pont : il envoie la position
des faders en Art-Net sur un univers libre, et Damogran l'écoute (**Réglages > Console**).

1. MagicQ, `Setup > DMX I/O` : univers 1 (les projecteurs) sur *None* ; univers 2 en Art-Net, univers Art-Net 1, broadcast.
2. `Patch` : 10 *Generic Dimmer* sur l'univers 2, adresses 1 à 10.
3. Pour chaque fader *n* : sélectionner le dimmer *n*, 100 %, `Record`, bouton **S** du fader *n*. `Clear`.
4. Dans Damogran, Réglages > Console & MIDI : bouger un fader l'allume sur le dessin (ou « Apprendre un fader »), puis choisir ce qu'il commande
   (intensité d'un spot ou de tous, blanc chaud/froid, teinte, master, blackout, GO d'une mémoire,
   ou **transition vers une mémoire** : le fader passe à la main de l'état actuel, en bas, à la mémoire, en haut).

**Contrôleur MIDI USB** : branché sur le PC, il est lu directement par le navigateur (Chrome ou Edge, page ouverte),
et ses faders et boutons s'affectent de la même façon dans Réglages > Console & MIDI.

Un fader n'agit que quand on le bouge : à la connexion, Damogran prend la position des faders sans rien changer.
MagicQ et Damogran tournent alors sur le même PC : c'est à tester avant un spectacle.

## Versions figées

Rien n'est installé « en dernière version » : tout est fixé, pour que le logiciel se comporte pareil d'un PC à l'autre.

| Quoi | Version | Où c'est fixé |
|---|---|---|
| Python | 3.12.7 | `Lancer.bat`, `Lancer.sh` (option `--python 3.12.7` de uv), `.python-version` |
| uv (installé par `Lancer.bat`) | 0.13.5 | `Lancer.bat` (adresse du script d'installation) |
| PeerJS (télécommande) | 1.5.5, avec empreinte SRI | `web/js/views/phone.js`, `remote/index.html`, `remote/mini.html` |
| qrcode-generator (QR code) | 1.4.4, avec empreinte SRI | `web/js/views/phone.js` |
| Bibliothèque Open Fixture Library (licence MIT) | commit `8fcc7867…` du dépôt | `app/ofl.py` (`OFL_COMMIT`), `data/ofl-index.json.gz` |

Le code lui-même n'a aucune dépendance (bibliothèque standard de Python) et reste compatible Python 3.8 à 3.14.
Pour changer une version, la modifier à ces endroits (et, pour une bibliothèque en ligne, recalculer son empreinte SRI).
Sans uv, `Lancer.sh` retombe sur le `python3` du système (3.8 ou plus) : ce cas-là n'est pas figé.
Python portable pour un PC sans Internet : `python-3.12.7-embed-amd64.zip` de python.org
(SHA-256 `0d57bb6cb078b74d23dbfe91f77d6780d45bed328911609f1f7ee2ba1606bf44`), extrait dans un dossier `python\`.
Mettre la bibliothèque à jour : changer `OFL_COMMIT`, télécharger
`https://codeload.github.com/OpenLightingProject/open-fixture-library/tar.gz/<OFL_COMMIT>` dans un dossier vide, puis
`python3 -I tools/build_ofl_index.py ARCHIVE` (l'archive est seulement lue, jamais extraite ni exécutée).
Données de la bibliothèque : Open Fixture Library, © Florian & Felix Edelmann et contributeurs, licence MIT (texte dans `data/ofl-LICENSE.txt`).

## Développement

Pas de compilation, pas d'étape de build : l'application est du Python standard et des scripts classiques servis tels quels
(le serveur assemble la page, voir « Structure du code »). Pour modifier : éditer, relancer `./Lancer.sh`, recharger la page.

Les tests (outils de développement seulement : l'application n'en a pas besoin) :

```
./tests/run.sh unit                     Python seul (bibliothèque standard) : config, migration, Open Fixture Library, lumière envoyée
NODE_PATH=$(npm root -g) ./tests/run.sh  tout, avec les tests d'interface (Node.js + Playwright, Chromium)
```
- `tests/test_*.py` : tests unitaires (`unittest`).
- `tests/artnet_golden.py` : rejoue des actions fixes et compare les paquets Art-Net à `tests/golden/artnet.json`.
  La lumière envoyée ne doit pas changer par accident. Pour la refaire exprès : `--generate DOSSIER`.
- `tests/ui/*.test.js` : le vrai logiciel, un navigateur piloté par script, de faux projecteurs. `harness.js` est le banc d'essai commun.
  Un test (`telephone-lien-autonome`, relais PeerJS) utilise Internet.

## Structure du code

```
damogran.py          point d'entrée (lance le serveur)
app/config.py        config.json / state.json, valeurs par défaut, modèles, groupes et positions (migration)
app/colors.py        couleurs des LED, blancs calculés avec le lime (et avec les LED présentes s'il manque une couleur)
app/effects.py       Chase, C'est la fête, Applaudissements
app/artnet.py        paquets Art-Net et RDM
app/discovery.py     découverte des nodes (ArtPoll) et des projecteurs (RDM)
app/ofl.py           bibliothèque de modèles (Open Fixture Library) : recherche, suggestions, RDM
data/ofl-index.json.gz  la bibliothèque, réduite et figée (construite par tools/build_ofl_index.py)
app/engine.py        état du plateau, sortie Art-Net, console / MIDI, ambiances et fondus
app/web.py           serveur web et API JSON
web/index.html       le plan de la page : feuilles de style, morceaux de HTML (<!-- include … -->) et scripts, dans l'ordre
web/css/             le style, un fichier par zone (NN-nom.css, chargés dans l'ordre des numéros)
web/partials/        les morceaux de HTML (en-tête, régie, plan, réglages, fenêtres…)
web/js/core/         bases : DOM (el, $), utilitaires, types de canaux, état, couleurs, appels à l'API
web/js/ui/           composants réutilisés : faders, fenêtres (openDlg), onglets (tabsBar)
web/js/views/        un fichier par vue : régie, spots, plan, réglages, projecteurs, modèles, console, télécommande,
                     mobile.js (mode téléphone : barre du bas, tiroir, Outils)
                     (le serveur recolle le tout en une seule page : la télécommande en a besoin telle quelle)
remote/index.html    page télécommande à héberger (Cloudflare Pages ou équivalent)
remote/mini.html     le même client en version courte, pour le « lien autonome » (data:)
```
