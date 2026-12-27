# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Les titulaires de la Carte Mobilité Inclusion (CMI) mention Stationnement (GIG/GIC) qui cherchent à se garer à Paris.

- **Situation prioritaire :** en mobilité, à l'approche de la destination ou à l'arrêt, sur smartphone, avec une décision à prendre en quelques secondes.
- **Usage secondaire :** préparer un trajet à l'avance, sur mobile ou sur ordinateur.

## Product Purpose

Trouver les places de stationnement réservées les plus proches à Paris, autour de sa position ou d'une destination, puis s'y rendre.

Le produit réussit quand la personne choisit une place et lance son itinéraire vite et sans se tromper.

## Positioning

Un service civique indépendant, consacré aux places GIG/GIC de Paris. Il interroge en direct les données ouvertes de la Ville et donne pour chaque place sa distance, ses caractéristiques et un itinéraire vers ses coordonnées.

## Operating Context

- Point de départ : géolocalisation, adresse ou lieu parisien, point choisi sur la carte, ou lien partagé. À défaut, le centre de Paris.
- Choix d'une place : sur la carte ou dans la liste triée par distance.
- Sortie : itinéraire vers Waze, Google Maps, Apple Plans ou OpenStreetMap, ou copie de l'adresse.
- Sur smartphone, la géolocalisation et les capteurs d'orientation demandent HTTPS. Le site peut être ajouté à l'écran d'accueil.

## Capabilities and Constraints

### Fonctions

- Rayon de 250 m, 500 m, 1 km ou 2 km.
- Filtres : toutes les places, élargies, 2 places et plus, signalisation conforme.
- Pour chaque place : distance, temps à pied, nombre de places, dimensions, implantation, signalisation et date du dernier relevé.
- Fonds de carte OpenStreetMap ou Plan IGN, emprise au sol des places, carte orientable.

### Limites

- Paris intra-muros uniquement.
- L'occupation des places en temps réel n'est pas publiée : rien ne doit laisser croire qu'une place est libre.

### Contraintes techniques

- Site statique, sans étape de build ni bibliothèque npm dans l'application.
- Toute nouvelle dépendance, même de développement, demande un accord.
- Les règles de code sont dans `AGENTS.md`.

### Termes

« CMI Stationnement », « GIG/GIC », « PMR », « emprise », « place élargie », « signalisation conforme ».

## Brand Commitments

- Nom : « PMR Paris ».
- Service indépendant : dire clairement qu'il n'est pas un service de la Ville de Paris, et ne rien présenter qui le fasse passer pour un service municipal officiel. Les données viennent d'Open Data Paris et de l'IGN Géoplateforme.
- Interface en français.
- Les choix visuels (palette, typographie, composants) ne sont pas arrêtés ici.

**État au 27 décembre 2026 :** le site cite ses sources de données mais n'affiche pas encore de mention d'indépendance. Son texte reste à approuver.

## Evidence on Hand

- Emplacements : jeu de données Open Data Paris « Stationnement sur voie publique — Emprises », filtré sur `regpri="GIG/GIC"`.
- Adresses et lieux : service d'autocomplétion de l'IGN Géoplateforme.
- Le dépôt affiche un total de 4 666 emprises, écrit en dur (`README.md`, `index.html`, `js/app.js`) : il n'a pas été revérifié.
- La fenêtre d'information (`index.html`) énonce la gratuité du stationnement sur voirie avec la CMI, jusqu'à 24 h consécutives : cette règle n'a pas été revérifiée.
- Identité existante : `favicon.svg`, `manifest.webmanifest`.
- Aucun témoignage, étude d'usage, mesure d'audience ni partenariat : ne pas en inventer.

## Product Principles

1. **La décision d'abord.** L'usage en mobilité, en quelques secondes, passe avant la préparation de trajet quand les deux s'opposent, sans retirer cette dernière.
2. **Ne rien promettre que les données ne disent pas.** Ni disponibilité en temps réel, ni information non publiée.
3. **Indépendance visible.** Les sources sont citées, sans se réclamer de la Ville de Paris.
4. **Paris, et seulement Paris.** Le périmètre est assumé ; hors de Paris, la personne est prévenue.
5. **L'accessibilité est acquise.** Aucune évolution ne fait reculer ce qui est déjà accessible.

## Accessibility & Inclusion

Cible : WCAG 2.2 niveau AA pour tous, sans privilégier un profil particulier. C'est un objectif, pas une conformité déjà auditée.

À préserver :

- tout se fait au clavier ; la fenêtre modale garde le focus, se ferme avec Échap et le rend ;
- les changements visibles sont exposés aux lecteurs d'écran (`aria-*`, `#sr-live`) ;
- contraste d'au moins 4,5:1 pour le texte et 3:1 pour les bordures de contrôles ;
- texte d'au moins `0.8rem` (12 px avec le réglage par défaut du navigateur) ;
- `prefers-reduced-motion` et `forced-colors: active` respectés ;
- cibles tactiles d'au moins 44 × 44 px sur mobile ;
- zones sûres des écrans (encoche, barre d'accueil) respectées.

Une partie de ces points est contrôlée par `tests/styles.test.js` et `tests/page/`.
