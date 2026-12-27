# Sources des règles

D'où vient chaque règle d'`AGENTS.md`. Sources consultées en décembre 2026.

| Règle | Source |
|---|---|
| Un fichier minimal : commandes et conventions non standard, sans paraphraser le code ni les linters | [Anthropic, Best practices](https://code.claude.com/docs/en/best-practices.md) ; [étude arXiv 2602.11988](https://arxiv.org/abs/2602.11988) (les fichiers trop généraux augmentent le coût sans gain) |
| Contrôler par une machine ce qui peut l'être | [Anthropic, Best practices](https://code.claude.com/docs/en/best-practices.md) |
| Dire quand demander l'accord, ne pas supprimer un test en échec | [GitHub, analyse de plus de 2 500 fichiers](https://github.blog/ai-and-ml/github-copilot/how-to-write-a-great-agents-md-lessons-from-over-2500-repositories/) |
| Pas de logique en double | [Martin Fowler, Beck Design Rules](https://martinfowler.com/bliki/BeckDesignRules.html) |
| Partager une règle, pas une ressemblance | [Sandi Metz, The Wrong Abstraction](https://sandimetz.com/blog/2016/1/20/the-wrong-abstraction) |
| Séparer ce qui décide de ce qui affiche | [Martin Fowler, Presentation Domain Separation](https://martinfowler.com/bliki/PresentationDomainSeparation.html) |
| Limites : 300 lignes par fichier, 50 par fonction, 3 paramètres, 4 niveaux, complexité 20 | valeurs par défaut d'ESLint : [max-lines](https://eslint.org/docs/latest/rules/max-lines), [max-lines-per-function](https://eslint.org/docs/latest/rules/max-lines-per-function), [max-params](https://eslint.org/docs/latest/rules/max-params), [max-depth](https://eslint.org/docs/latest/rules/max-depth), [complexity](https://eslint.org/docs/latest/rules/complexity) |
| Pas de cycle entre modules, `catch` vide justifié | [Google JavaScript Style Guide](https://google.github.io/styleguide/jsguide.html) |
| `textContent` plutôt que HTML brut, gabarits échappés pour tous les puits (DOM et Leaflet) | [OWASP, DOM based XSS Prevention](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html) |
| Couleurs définies une seule fois | [MDN, Using CSS custom properties](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Cascading_variables/Using_custom_properties) |
| Ni `!important` ni identifiant, classes avec tirets, sections commentées | [Google HTML/CSS Style Guide](https://google.github.io/styleguide/htmlcssguide.html) |
| Variantes de classe notées `--` (`.badge--wide`) | [BEM, Two Dashes style](https://en.bem.info/methodology/naming-convention/#two-dashes-style) |
| Garder un focus visible | [MDN, outline](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/outline) ; [WCAG 2.2, Focus Visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) |
| Tailles de texte en `rem` | [MDN, font-size](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/font-size) |
| Notation et propriétés CSS | [stylelint-config-standard](https://github.com/stylelint/stylelint-config-standard) |
| Élément natif avant un `role` | [W3C, Using ARIA](https://www.w3.org/TR/using-aria/) |
| Rien d'interactif dans un `role="button"` | [WAI-ARIA 1.2, contenu présentationnel](https://www.w3.org/TR/wai-aria-1.2/#childrenArePresentational) |
| Focus d'une fenêtre modale | [W3C, Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) |
| Annoncer les changements | [WCAG 2.2, Status Messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) |
| Tester le résultat observable, données réalistes, nom du test explicite, réseau simulé | [JavaScript Testing Best Practices](https://github.com/goldbergyoni/javascript-testing-best-practices) |
| Un test échoue quand le code est cassé, commentaires sur le pourquoi | [Google, What to look for in a code review](https://google.github.io/eng-practices/review/reviewer/looking-for.html) |
| Un sujet par pull request, réorganisation séparée des corrections, tests dans la même pull request | [Google, Small CLs](https://google.github.io/eng-practices/review/developer/small-cls.html) |
| Titres de pull request au format Conventional Commits (`type(portée): …`, `!` pour une rupture) | [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) ; [Angular Commit Message Format](https://github.com/angular/angular/blob/main/contributing-docs/commit-message-guidelines.md) ; [release-please](https://github.com/googleapis/release-please) |

## Choix propres au projet

- **Un seul `AGENTS.md` pour tous les agents.** Évite de maintenir des fichiers propres à un seul outil (comme `.claude/rules/`, `CLAUDE.md` ou `GEMINI.md`) : [AGENTS.md](https://agents.md/) est lu par les agents utilisés sur ce dépôt et reste lisible par tout contributeur humain.
- **Vérifier dans Chrome avant la fusion.** Demande du propriétaire du projet : jsdom n'affiche rien.
- **Partager dès la deuxième utilisation.** L'usage courant ([règle de trois](https://en.wikipedia.org/wiki/Rule_of_three_%28computer_programming%29)) attend la troisième. Ici, aucune copie n'est acceptée.
- **Pas de bibliothèque dans l'application, `npm test` sans installation.** Choix d'origine du projet, voir le README.
- **Code en anglais, textes et échanges en français.** Usage déjà en place dans le dépôt (seul le préfixe Conventional Commits des commits et pull requests est en anglais, exigé par release-please).
- **Écrire `max-width` et non `width <=` dans les `@media`.** La nouvelle notation n'est pas comprise par [Safari avant 16.4](https://caniuse.com/css-media-range-syntax), donc par d'anciens iPhone.
- **Nommer les nombres, annulation ignorée.** Conventions du dépôt.
