# PMR Paris — Trouver une place de stationnement CMI (GIG/GIC)

Application web légère et accessible permettant aux détenteurs d’une **Carte Mobilité Inclusion (CMI) — mention Stationnement** de trouver instantanément les places réservées **PMR (GIG/GIC)** les plus proches à Paris et de les afficher sur **OpenStreetMap**.

Projet citoyen indépendant, non affilié à la Ville de Paris.

## Fonctionnalités

- **Géolocalisation en 1 clic** (« Me localiser ») pour afficher immédiatement les places PMR autour de votre position.
- **Recherche d’adresse ou de lieu à Paris** (rues, numéros, hôpitaux, gares, musées…) avec autocomplétion via l’API officielle [IGN Géoplateforme](https://geoservices.ign.fr/documentation/services/services-geoplateforme/autocompletion).
- **Carte interactive OpenStreetMap (Leaflet)** avec bascule de fond de carte (`OpenStreetMap` / `Plan IGN`), affichage du rayon de recherche et tracé exact des emprises au sol (`geo_shape`) lors du zoom ou de la sélection.
- **Carte dans le sens de déplacement** : le bouton boussole tourne la carte selon les capteurs du téléphone ou, en roulant, le cap GPS ; un second appui la remet nord en haut. La carte se tourne aussi à deux doigts, et le bouton la remet alors au nord. Les capteurs demandent HTTPS (rotation par [leaflet-rotate](https://github.com/Raruto/leaflet-rotate)).
- **Tri par distance réelle** avec estimation du temps de trajet à pied, nombre de places, dimensions, implantation et conformité de la signalisation.
- **Filtres rapides** : toutes les places, places **élargies** (mises en avant en vert turquoise), emplacements de **2+ places**, ou **signalisation conforme**.
- **Itinéraire en 1 clic** vers **Waze**, **Google Maps**, **Apple Plans** ou **OpenStreetMap** aux coordonnées exactes de la place sélectionnée, plus copie rapide de l’adresse.
- **Interface responsive mobile & desktop** avec manifeste PWA (ajoutable à l’écran d’accueil sur smartphone).

## Source des données

Les emplacements sont interrogés en direct depuis l’API Explore v2.1 d’**Open Data Paris** :

- Jeu de données : [Stationnement sur voie publique — Emprises](https://opendata.paris.fr/explore/assets/stationnement-sur-voie-publique-emprises/)
- Filtre appliqué : `regpri="GIG/GIC"` (4 666 emprises recensées à Paris intra-muros)

> **Note :** Les données publiques de la Ville de Paris recensent la localisation et les caractéristiques des emplacements, mais n’indiquent pas leur occupation en temps réel.

## Lancer en local

Aucune étape de build ni dépendance npm n’est requise. Servez simplement le dossier via n’importe quel serveur HTTP statique :

```bash
python3 -m http.server 8080
```

Puis ouvrez `http://localhost:8080` dans votre navigateur.

## Tests

Les tests unitaires se trouvent dans le dossier `tests/` et utilisent le lanceur intégré de Node (`node:test`, `node:assert`) : rien à installer. Depuis la racine du dépôt, avec Node 20 ou plus récent :

```bash
npm test
```

La commande (équivalente à `node --test`) rend un code de retour non nul si un test échoue. Les réponses d’Open Data Paris et de l’IGN sont simulées : les tests ne font aucun appel réseau. Les tests de la page, dans `tests/page/`, chargent `index.html` dans [jsdom](https://github.com/jsdom/jsdom) : ils demandent `npm ci`, puis `npm run test:page`. Tous sont lancés à chaque pull request par le workflow GitHub Actions `.github/workflows/test.yml`.

## Contribuer

Les règles de code, communes aux personnes et aux agents, sont dans [`AGENTS.md`](AGENTS.md). Avant chaque pull request, avec Node 22 (version utilisée par GitHub Actions) :

```bash
npm ci          # une seule fois : outils de contrôle, inutiles pour lancer le site
npm run check   # ESLint, Stylelint, code recopié (jscpd) et tests
```

GitHub Actions lance les mêmes contrôles à chaque pull request.

## Déploiement sur GitHub Pages

Le projet est 100 % statique (HTML / CSS / JS natifs) et prêt pour **GitHub Pages** :

1. Dans les paramètres du dépôt GitHub : **Settings → Pages**.
2. Sous **Build and deployment**, sélectionnez **Deploy from a branch**, branche `main`, dossier `/ (root)`.
3. Enregistrez : votre site est en ligne en HTTPS (requis pour la géolocalisation GPS sur smartphone).

## Licence

Le code de ce dépôt est publié sous licence [MIT](LICENSE).

Les données et les services tiers gardent leurs propres licences. Aucune donnée n’est recopiée dans le dépôt : l’application les interroge en direct.

- **Emplacements** : jeu de données [Stationnement sur voie publique — Emprises](https://opendata.paris.fr/explore/datasets/stationnement-sur-voie-publique-emprises/) de la Ville de Paris, sous [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/).
- **Adresses et lieux** : [IGN Géoplateforme](https://geoservices.ign.fr/documentation/services/services-geoplateforme/autocompletion), en [Licence Ouverte Etalab 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/).
- **Fonds de carte** : tuiles [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL) et Plan IGN © IGN (Licence Ouverte Etalab 2.0).
- **Bibliothèques chargées par CDN, non recopiées dans le dépôt** : Leaflet (BSD-2-Clause), leaflet-rotate (GPL-3.0).
- **Polices** : Inter et Plus Jakarta Sans auto-hébergées dans `fonts/` (sous-ensemble latin variable), sous SIL Open Font License ; licences dans `fonts/OFL-Inter.txt` et `fonts/OFL-PlusJakartaSans.txt`.
