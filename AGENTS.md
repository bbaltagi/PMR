# Règles du dépôt

Pour toute contribution, humaine ou faite par un agent. Seule source des règles : ne pas créer de `CLAUDE.md` ni de `GEMINI.md`. L'origine de chaque règle est dans `docs/sources-des-regles.md` : une nouvelle règle y ajoute la sienne.

## Commandes

```bash
npm ci                              # une seule fois : outils de contrôle
npm run check                       # ESLint, Stylelint, code recopié, tests : doit réussir avant de livrer
node --test tests/format.test.js    # un seul fichier de tests
```

Si un contrôle échoue, corriger le code : ne pas relever un seuil, ajouter une exception, ni supprimer ou affaiblir un test. Une règle fausse se change dans une pull request séparée, avec la raison.

## Une règle, une implémentation

- Avant d'écrire une fonction, chercher l'existant par le nom **et** par le comportement (`grep` sur `toFixed`, `AbortController`, `aria-pressed`…), puis l'importer.
- Dès la deuxième utilisation d'une même règle, déplacer le code dans un module partagé et remplacer tous les exemplaires d'un coup. Si une correction en a besoin, faire d'abord ce regroupement dans sa propre pull request.
- Partager une règle, pas une ressemblance. Deux codes qui doivent toujours changer ensemble n'en font qu'un. Deux codes qui se ressemblent mais changent pour des raisons différentes restent séparés, plutôt que réunis par une fonction pleine de paramètres et de `if`.
- Quand un défaut est corrigé, chercher le même ailleurs : le corriger aussi, ou ouvrir une issue.

`npm run check` ne voit pas une même règle réécrite autrement : l'auteur et le relecteur la cherchent.

À utiliser, jamais à réécrire :

- requête réseau : une fonction de `js/api.js` qui appelle `fetchJson`, avec `timeoutMs` et `signal` pour toute nouvelle requête ;
- donnée insérée dans du HTML : `escapeHtml` (`js/format.js`) ;
- boutons à bascule : `setPressedButtons` (`js/ui.js`) ;
- distance, temps à pied, rayon, dimensions, nombre de places, date : `js/format.js`.

## Code

- Site statique, sans étape de build ni bibliothèque npm dans l'application. Demander avant d'ajouter une dépendance, même de développement.
- Séparer ce qui décide de ce qui affiche : un calcul, un texte ou un choix va dans un module sans DOM ni réseau, pas dans le code de la page.
- Quand une limite d'ESLint est dépassée, vérifier si la fonction ou le fichier mêle plusieurs rôles et le découper selon ses rôles plutôt qu'au hasard.
- ESLint vérifie l'accès au réseau et au DOM, et le sens des imports. Un nouveau module s'ajoute à `LAYERS` dans `eslint.config.js`.
- Un nombre dont le sens n'est pas évident a un nom (`TOAST_DURATION_MS`).
- Une annulation (`AbortError`) est ignorée. Toute autre erreur est signalée à l'utilisateur. Un `catch` qui ne fait rien explique pourquoi en commentaire.
- Du texte s'insère avec `textContent`. Toute chaîne HTML construite avec des données vient d'un gabarit de `js/templates.js` (où toute donnée passe par `escapeHtml`) et n'est injectée que par `js/ui.js` ou par les méthodes Leaflet de `js/search-origin.js` et `js/spot-markers.js`.

## Feuille de style

- Les couleurs, ombres et `--z-*` sont définis dans `:root` (`js/map.js` les lit via `readColor`). Avant d'ajouter une variable, chercher celle qui a déjà ce rôle.
- Placer une règle dans la section commentée de son composant, et supprimer celles qui ne servent plus.
- Stylelint et `tests/styles.test.js` contrôlent le reste (classes en minuscules avec tirets et variantes `--`, ni identifiant ni `!important`, focus visible, tailles de texte en `rem`, contrastes et classes inutilisées).

## Accessibilité

- Utiliser l'élément HTML natif (`button`, `a`, `dialog`) avant un `role`. Ne jamais mettre un lien ou un bouton dans un élément qui a le rôle `button`.
- Tout ce qui se fait à la souris se fait au clavier. Une fenêtre modale garde le focus, se ferme avec Échap et rend le focus au bouton d'origine.
- Un changement visible est aussi exposé aux lecteurs d'écran (`aria-*`, `#sr-live`).

## Tests

- Ni réseau ni attente réelle : simuler `fetch`, et l'horloge avec `t.mock.timers`. `npm test` doit fonctionner sans rien installer.
- Une correction de bug commence par un test qui échoue sans elle. Un nouveau comportement arrive avec ses tests, cas limites compris.
- Tester le résultat observable, pas les détails internes, avec des données réalistes. Le nom du test dit le cas et le résultat attendu.
- Un module sans DOM se teste dans `tests/`. Ce que fait la page se teste dans `tests/page/` avec `openPage`, qui charge la vraie page dans jsdom : agir comme l'utilisateur, puis vérifier ce qu'il voit.
- jsdom ne calcule ni l'affichage ni la vraie carte : un changement visible se vérifie aussi dans Chrome, en bureau et en mobile, avant la fusion.

## Nommage des pull requests

- Les fusions sur `main` se font en squash avec le titre de la pull request comme sujet du commit : release-please en tire les versions et les notes de version.
- Le titre d'une pull request (et le sujet du commit s'il est unique) suit les Conventional Commits, sans espace avant `:` : `<type>[(portée)][!]: <description en français>` (exemple : `fix(carte): corriger la boussole sur Chrome mobile`).
- Types qui publient une version : `feat` (mineure), `fix`, `perf`, `revert` (correctif), et `!` ou `BREAKING CHANGE:` (majeure).
- Types sans nouvelle version : `docs`, `style`, `refactor`, `test`, `build`, `ci`, `chore`, `deps`.
- La PR de release ouverte par release-please n'obtient ses contrôles qu'une fois le secret de dépôt `RELEASE_PLEASE_TOKEN` posé (jeton personnel fine-grained : Contents, Pull requests et Issues en écriture) ; sans lui, GitHub attend le clic « Approve workflows to run » avant de lancer la CI de cette PR.

## Livraison

- Code, commentaires et noms de tests en anglais. Interface, documentation, commits, issues et pull requests en français.
- Un commentaire explique une raison que le code ne montre pas.
- Une pull request par sujet, avec `Closes #…` si une issue existe. Une réorganisation ne se mélange pas à une correction. Un défaut hors sujet devient une issue.
- Faire relire par un autre agent ou une autre personne avant la fusion.
