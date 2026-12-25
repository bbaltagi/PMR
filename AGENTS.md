# Règles du dépôt

Ces règles s'appliquent à toute contribution, humaine ou faite par un agent. Ce fichier est leur seule source : ne pas créer de `CLAUDE.md` ni de `GEMINI.md`, qui le remplaceraient ou le contrediraient.

## Avant de livrer

```bash
npm ci          # une seule fois : outils de contrôle
npm run check   # ESLint, code recopié, tests
```

`npm run check` doit réussir. Ne pas relever un seuil, désactiver une règle ou ajouter une exception pour y arriver : corriger le code. Si la règle est fausse, la changer dans une pull request séparée, avec la raison.

## Où va le code

Site statique : HTML, CSS et modules JS natifs, sans étape de build ni bibliothèque npm dans l'application. Les paquets npm servent uniquement aux contrôles.

| Fichier | Contenu | Accès |
|---|---|---|
| `js/format.js` | mise en forme de textes, nombres et dates, échappement HTML | aucun |
| `js/filters.js` | règles de filtrage | aucun |
| `js/api.js` | requêtes et transformation des réponses, calculs géographiques | réseau |
| `js/map.js` | carte Leaflet et liens d'itinéraire | page, `L` |
| `js/ui.js` | rendu HTML et état des composants | page |
| `js/app.js` | état de l'application, enchaînement des actions, écouteurs | page |

- Un nouveau module est un module de calcul, sans page ni réseau, sauf déclaration dans `eslint.config.js`.
- Une décision qui peut se calculer sans la page va dans un module de calcul, pas dans `app.js`, pour pouvoir être testée.
- Les imports vont vers le bas : `app.js` → `ui.js` → `map.js` → `api.js` → `filters.js` → `format.js`. Jamais dans l'autre sens. Un nouveau module s'ajoute à `LAYERS` dans `eslint.config.js`.

## Une règle, une implémentation

1. Avant d'écrire une fonction, chercher l'existant par le nom **et** par le comportement (`grep` sur `toFixed`, `AbortController`, `aria-pressed`…).
2. Si elle existe, l'importer. S'il manque un cas, lui ajouter un paramètre plutôt que d'en écrire une variante.
3. À la deuxième utilisation, déplacer le code dans le module partagé et remplacer **tous** les exemplaires dans la même pull request.
4. Quand un défaut est corrigé, chercher le même défaut ailleurs : le corriger aussi, ou ouvrir une issue.

`npm run check` repère les copies, même un peu modifiées. Il ne voit pas une même règle réécrite autrement : c'est à l'auteur et au relecteur de la chercher.

Points de passage obligés :

- requête réseau : `fetchJson` dans `js/api.js` ; toute nouvelle requête lui passe un délai maximal (`timeoutMs`) et le `signal` d'annulation ;
- donnée insérée dans du HTML : `escapeHtml` ;
- groupe de boutons à bascule : `setPressedButtons` ;
- distance, rayon, dimensions, nombre de places, date : fonctions de `js/format.js`.

## Tests

- `node:test` et `node:assert/strict`, un fichier `tests/<module>.test.js` par module (`tests/requests.test.js` pour les requêtes de `api.js`). `npm test` doit fonctionner sans rien installer.
- Ni réseau ni attente réelle : simuler `fetch`, et l'horloge avec `t.mock.timers`.
- Une correction de bug commence par un test qui échoue sans elle. Une nouvelle fonction exportée a un cas nominal et un cas limite.
- Tester le résultat observable, pas les détails internes. Ne pas modifier un test existant pour faire passer un changement censé ne rien changer.
- `app.js`, `ui.js` et `map.js` n'ont pas de test automatique : vérifier dans un navigateur et écrire dans la pull request ce qui a été vérifié.

## Écriture

- Code, commentaires et noms de tests en anglais. Interface, documentation, commits, issues et pull requests en français.
- Un commentaire explique une raison que le code ne montre pas.
- Une annulation (`AbortError`) est ignorée, toute autre erreur est signalée à l'utilisateur ou traitée explicitement.
- Accessibilité : un changement d'état visible est aussi exposé aux lecteurs d'écran (`aria-*`, `#sr-live`).

## Livraison

- Une branche et une pull request par sujet, avec `Closes #…`. Un défaut trouvé hors sujet devient une issue.
- Une réorganisation ne change pas le comportement et ne se mélange pas à une correction.
- Relire son propre diff, puis le faire relire par un autre agent ou une autre personne avant la fusion.
