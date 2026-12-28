---
name: PMR Paris
description: Interface civique de mobilité, accessible et contrastée, pour trouver une place CMI Stationnement à Paris.
colors:
  bleu-mobilite: "rgb(var(--primary-channels))"
  bleu-mobilite-survol: "hsl(214deg 88% 31%)"
  bleu-mobilite-voile: "hsl(214deg 88% 95%)"
  bleu-mobilite-lisere: "hsl(214deg 72% 82%)"
  bleu-mobilite-texte: "#0b3c85"
  turquoise-elargie: "rgb(var(--wide-channels))"
  turquoise-elargie-voile: "hsl(172deg 62% 93%)"
  turquoise-elargie-lisere: "hsl(172deg 52% 76%)"
  vert-conforme: "hsl(152deg 64% 30%)"
  vert-conforme-voile: "hsl(152deg 55% 94%)"
  ambre-alerte: "hsl(34deg 88% 31%)"
  ambre-alerte-voile: "hsl(38deg 92% 94%)"
  ambre-alerte-lisere: "#f4d39b"
  ambre-alerte-texte: "#7c4308"
  rouge-erreur-voile: "hsl(356deg 80% 95%)"
  rouge-erreur-lisere: "#f5b7be"
  rouge-erreur-texte: "#881326"
  orange-point-choisi: "rgb(var(--manual-origin-channels))"
  waze-fond: "#e8f8fd"
  waze-fond-survol: "#d5f2fb"
  waze-bordure: "#1c7fa4"
  waze-texte: "#09526c"
  gmaps-fond: "#eef4ff"
  gmaps-fond-survol: "#dfeaff"
  gmaps-bordure: "#3f74c9"
  gmaps-texte: "#1649a3"
  encre: "rgb(var(--ink-channels))"
  ardoise: "#475569"
  ardoise-discrete: "#56657a"
  ardoise-inverse: "#cbd5e1"
  blanc-surface: "rgb(var(--surface-channels))"
  gris-application: "#f3f5f8"
  gris-en-retrait: "#eef2f7"
  gris-survol: "#f8fafc"
  bleu-selection: "#f8fbff"
  gris-carte: "#e5e9ef"
  gris-squelette: "#edf2f7"
  gris-pied-entete: "#fafbfd"
  filet-leger: "#e2e8f0"
  bordure-controle: "#6f7b8f"
typography:
  display:
    fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1.15rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1.05rem"
    fontWeight: 800
    lineHeight: 1.3
  action:
    fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.93rem"
    fontWeight: 700
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-compact:
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.9rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.8rem"
    fontWeight: 600
    lineHeight: 1.3
  label-caps:
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.8rem"
    fontWeight: 700
    letterSpacing: "0.04em"
rounded:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  pill: "9999px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "10px"
  lg: "12px"
  xl: "14px"
  gutter: "18px"
components:
  button-primary:
    backgroundColor: "{colors.bleu-mobilite}"
    textColor: "{colors.blanc-surface}"
    typography: "{typography.action}"
    rounded: "{rounded.md}"
    padding: "10px 14px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.bleu-mobilite-survol}"
  button-secondary:
    backgroundColor: "{colors.blanc-surface}"
    textColor: "{colors.encre}"
    rounded: "{rounded.sm}"
    padding: "8px 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.gris-en-retrait}"
  button-icon:
    backgroundColor: "{colors.blanc-surface}"
    textColor: "{colors.ardoise}"
    rounded: "{rounded.sm}"
    size: "38px"
  input-search:
    backgroundColor: "{colors.blanc-surface}"
    textColor: "{colors.encre}"
    rounded: "{rounded.md}"
    padding: "10px 38px"
    height: "44px"
  chip-filter:
    backgroundColor: "{colors.blanc-surface}"
    textColor: "{colors.ardoise}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "5px 11px"
    height: "32px"
  chip-filter-active:
    backgroundColor: "{colors.bleu-mobilite-voile}"
    textColor: "{colors.bleu-mobilite}"
  chip-filter-wide-active:
    backgroundColor: "{colors.turquoise-elargie-voile}"
    textColor: "{colors.turquoise-elargie}"
  segment-radius:
    textColor: "{colors.ardoise}"
    rounded: "{rounded.xs}"
    padding: "5px 10px"
    height: "30px"
  segment-radius-active:
    backgroundColor: "{colors.bleu-mobilite}"
    textColor: "{colors.blanc-surface}"
  card-spot:
    backgroundColor: "{colors.blanc-surface}"
    textColor: "{colors.encre}"
    rounded: "{rounded.md}"
    padding: "13px 14px"
  card-spot-selected:
    backgroundColor: "{colors.bleu-selection}"
  pill-distance:
    backgroundColor: "{colors.bleu-mobilite-voile}"
    textColor: "{colors.bleu-mobilite}"
    rounded: "{rounded.pill}"
    padding: "3px 9px"
  badge-wide:
    backgroundColor: "{colors.turquoise-elargie-voile}"
    textColor: "{colors.turquoise-elargie}"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "3px 8px"
  badge-ok:
    backgroundColor: "{colors.vert-conforme-voile}"
    textColor: "{colors.vert-conforme}"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "3px 8px"
  badge-warn:
    backgroundColor: "{colors.ambre-alerte-voile}"
    textColor: "{colors.ambre-alerte}"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "3px 8px"
  button-nav-waze:
    backgroundColor: "{colors.waze-fond}"
    textColor: "{colors.waze-texte}"
    rounded: "{rounded.sm}"
    padding: "7px 10px"
    height: "38px"
  button-nav-gmaps:
    backgroundColor: "{colors.gmaps-fond}"
    textColor: "{colors.gmaps-texte}"
    rounded: "{rounded.sm}"
    padding: "7px 10px"
    height: "38px"
  view-toggle:
    backgroundColor: "{colors.encre}"
    textColor: "{colors.ardoise-inverse}"
    rounded: "{rounded.pill}"
    padding: "4px"
---

# Design System: PMR Paris

## Overview

**Creative North Star: "La signalétique de poche"**

L'interface actuelle se définit elle-même, en tête de `css/styles.css`, comme une interface civique de mobilité, accessible et à fort contraste, pour la CMI Stationnement. Elle se lit comme une signalétique tenue dans la main : un bleu franc pour l'action et la position, un turquoise réservé aux places élargies, des surfaces blanches, des textes encre et des bordures nettes autour de tout ce qui se manipule.

La carte et la liste portent le même contenu. Sur grand écran elles sont côte à côte ; sous 900 px, une pastille sombre bascule de l'une à l'autre. Le reste se tient en retrait : en-tête compact, contrôles groupés, profondeur discrète, mouvements courts qui signalent un état.

Ce document décrit le système visuel en place au 28 décembre 2026, retenu comme base de raffinement (issue #70).

**Key Characteristics:**
- Un bleu d'action, un turquoise de qualification, des neutres ardoise.
- Contrôles bordés d'un gris à 3:1 ; séparateurs décoratifs plus pâles.
- Deux polices : Plus Jakarta Sans pour repérer, Inter pour lire.
- Coins arrondis, pastilles pour les filtres et les contrôles flottants.
- Panneaux translucides et ombres teintées d'encre au-dessus de la carte.

## Colors

Une palette claire, à dominante neutre, où chaque teinte vive porte un sens. Les couleurs qui servent aussi aux ombres sont écrites en canaux dans `:root` : bleu mobilité `12 84 184`, turquoise `15 117 105`, orange `234 88 12`, encre `15 23 42`, blanc `255 255 255`.

### Primary
- **Bleu mobilité** (`bleu-mobilite`) : bouton « Me localiser », identité, distance, sélection, focus, repères standard et position GPS. Repris dans `theme-color`, le manifeste et `favicon.svg`.
- Ses dérivés : survol (`bleu-mobilite-survol`), voile des états actifs et des messages d'information (`bleu-mobilite-voile`, `bleu-mobilite-lisere`, `bleu-mobilite-texte`).

### Secondary
- **Turquoise élargie** (`turquoise-elargie`) : places élargies seulement, en badge, filtre, repère, emprise et légende, avec son voile et son liseré.

### Tertiary
- **Vert conforme** (`vert-conforme`) : signalisation conforme.
- **Ambre alerte** (`ambre-alerte`) : signalisation à vérifier et avertissements.
- **Rouge erreur** (`rouge-erreur-texte` sur `rouge-erreur-voile`) : messages d'erreur.
- **Orange point choisi** (`orange-point-choisi`) : point de recherche posé par la personne, à la différence de sa position GPS.
- **Couleurs des applications de navigation** (`waze-*`, `gmaps-*`) : les deux boutons d'itinéraire Waze et Google Maps seulement.

### Neutral
- **Encre** (`encre`) : texte principal, fond de la pastille Carte / Liste, du toast et du compteur de places.
- **Ardoise** (`ardoise`, `ardoise-discrete`, `ardoise-inverse`) : texte secondaire, texte discret, texte sur fond encre.
- **Blanc surface** (`blanc-surface`) et **gris** (`gris-application`, `gris-en-retrait`, `gris-survol`, `gris-carte`, `gris-squelette`, `gris-pied-entete`) : surfaces et couches.
- **Bordure contrôle** (`bordure-controle`) pour les champs et boutons ; **filet léger** (`filet-leger`) pour les séparateurs décoratifs.

### Named Rules

**The Turquoise Rule.** Le turquoise signifie « place élargie » et rien d'autre.

**The Two Borders Rule.** Un contrôle prend la bordure à 3:1 ; le filet pâle ne sert qu'à séparer. Font exception les boutons pleins, les segments logés dans un groupe déjà bordé et les boutons d’effacement et de fermeture.

**The Declared Once Rule.** Une couleur se définit dans `:root` ; la carte la lit avec `readColor`.

## Typography

**Display Font:** Plus Jakarta Sans (puis polices système)
**Body Font:** Inter (puis polices système)

**Character:** une grotesque ronde et grasse pour ce qu'on repère d'un coup d'œil (nom, adresse, distance, action), une police neutre pour le détail. La racine vaut 93,75 % du réglage du navigateur, soit 15 px par défaut.

### Hierarchy
- **Display** (800, 1.15rem, 1.2) : nom du produit et titre de la fenêtre d'information ; 1.02rem pour le nom sous 900 px.
- **Title** (800, 1.05rem, 1.3) : adresse et distance d'une place, titre de la fiche sur la carte. Les titres sont équilibrés (`text-wrap: balance`), les paragraphes en `pretty`.
- **Action** (700, 0.93rem) : « Me localiser » ; les autres boutons en Plus Jakarta Sans vont de 0.85 à 0.86rem.
- **Body** (400, 1rem, 1.5) : texte par défaut ; 0.9rem à 1.6 dans la fenêtre d'information.
- **Label** (600, 0.8rem, 1.3) : badges, filtres, métadonnées.
- **Label caps** (700, 0.8rem, 0.04em, capitales) : « Rayon », « Itinéraire vers cette place » ; les libellés de caractéristiques sont en capitales à 0.03em.

### Named Rules

**The Twelve Pixel Floor Rule.** Aucun texte sous 0.8rem, toujours en `rem`.

**The Aligned Figures Rule.** Distances, temps à pied, rayons et compteur de résultats utilisent `tabular-nums`.

## Layout

Coque pleine hauteur (`100dvh`) en deux zones : une barre latérale de 420px (en-tête, rayon et filtres, message, compteur, liste) et la carte, qui prend le reste.

Sous 900 px, les zones s'empilent. Le rayon et les filtres se replient sous un bouton qui les résume (« 500 m · Toutes »), sur la ligne de « Me localiser » (un grand texte les passe à la ligne), fermé à l'arrivée et refermé quand une fiche s'ouvre sur la carte. La vue « Carte » garde au-dessus de la carte l'en-tête, le compteur, l'origine des distances et le raccourci vers la place la plus proche ; la vue « Liste » masque la carte. La pastille Carte / Liste flotte en bas, et les listes, messages, zooms et crédits réservent sa place. Les boutons de fond de carte et de recherche laissent libre la colonne du zoom, même avec un texte agrandi. La légende reste sous les fonds de carte, en plus compact ; l'aide au clic droit disparaît. Sur un écran de moins de 40em de haut, le sous-titre cède sa place à la carte. Sur une carte de moins de 16em de haut, les boutons de zoom s'effacent avant d'atteindre la boussole.

Sur un téléphone tenu à l'horizontale (à partir de 40em de large), la liste, défilable, et la carte, sur toute la hauteur, sont côte à côte et la pastille disparaît. Avec un grand texte, la requête en `em` ne s'applique plus et la page défile.

Le rythme est serré, avec des pas de 6, 8, 10, 12 et 14px, et une marge latérale de 18px (14px sous 900 px). Ces valeurs sont observées dans la feuille de style, sans variable CSS.

Les grilles de caractéristiques et d'itinéraires ont deux colonnes au plus, puis une quand le texte grandit. Des requêtes de conteneur dégagent les contrôles d'une carte trop basse. Une fenêtre trop courte fait défiler toute la page. Les zones sûres (`env(safe-area-inset-*)`) sont respectées en haut et en bas. Sous 900 px et sur écran tactile de toute largeur (`pointer: coarse`), les boutons, filtres, liens d'itinéraire, suggestions, liens d'évitement et repères offrent une cible d'au moins 44px.

## Elevation & Depth

Une profondeur discrète à trois niveaux : surfaces posées, contrôles flottants sur la carte, couches passagères. Les ombres sont teintées d'encre, et de bleu sous les éléments bleus. Au-dessus de la carte, le sélecteur de fond, la légende, la boussole et l'aide sont presque opaques avec un flou de 6 à 8px ; les crédits sont opaques.

### Shadow Vocabulary
- **Repos** (`--shadow-xs`) : cartes, champ, groupe de rayon.
- **Survol et flottant léger** (`--shadow-sm`) : carte survolée, contrôles sur la carte.
- **Flottant** (`--shadow-md`) : « Rechercher dans cette zone ».
- **Passager** (`--shadow-lg`) : suggestions, fiche, fenêtre, toast, pastille, lien d'évitement.
- **Sélection** (`--shadow-card-selected`, `--halo-standard`, `--halo-wide`) : anneau autour de la place choisie.

L'ordre d'empilement suit les variables `--z-*`.

### Named Rules

**The State Lifts Rule.** La profondeur monte avec l'état ou avec le recouvrement, jamais pour décorer une surface au repos.

## Shapes

Tout est arrondi, à des degrés qui disent la nature de l'objet : 6px (badges, segments), 8px (boutons), 12px (cartes, champ, messages, fiche, bouton principal), 16px (fenêtre d'information), 26px (sélecteur de fond sur mobile : une pastille sur une ligne, un rectangle arrondi sur deux), pastille (filtres, distance, contrôles flottants, toast), cercle (boussole, fermeture, position). Le bloc d'identité a ses propres rayons (11px, 9px sous 900 px).

La forme signature est le repère de place : une goutte de 34px, pivotée de 45 degrés, bordée de blanc, portant le fauteuil, avec une pastille encre pour le nombre de places. La place élargie se reconnaît sans la couleur : un cartouche droit, plus large que haut (38 × 29px), à double liseré blanc et courte pointe ; la légende reprend les deux formes. La place la plus proche est cerclée d'encre au repos. La position GPS est un disque, le point choisi à la main un losange, tous deux à halo pulsé. Sur les écrans tactiles, la zone de 44px d'un repère dépasse son dessin sans déplacer sa pointe. Le rayon de recherche est un cercle en tirets ; les emprises sont des polygones teintés comme leur repère. Les icônes sont des SVG en ligne, au trait arrondi ou pleins.

## Components

### Buttons
Francs et tactiles, avec une transition de 150 ms.
- **Principal :** bleu plein, coins 12px, pleine largeur, ombre bleue. Survol plus foncé, appui enfoncé de 1px, chargement à 0.88 d'opacité.
- **Secondaire et icône :** fond blanc, bordure contrôle ; au survol, fond en retrait et bordure bleue.
- **La plus proche :** bouton blanc bordé de bleu, au-dessus de la carte du téléphone ; il ouvre la fiche de cette place.
- **Rechercher dans cette zone :** pastille flottante qui devient bleue au survol.
- **Itinéraire :** liens en grille ; Waze et Google Maps teintés, les autres neutres, « Copier l’adresse » sur toute la largeur. Dans la fiche de la carte, la grille reste épinglée en bas tant que la carte fait au moins 18em de haut. La carte de la liste rappelle que la disponibilité n'est pas publiée. Dans la fiche, « Copier l’adresse » suit les itinéraires et une signalisation non conforme s'écrit sous l'adresse.

### Chips
- **Filtres :** pastilles bordées ; actives, voile et bordure bleus, ou turquoise pour « Élargies ».
- **Rayon :** contrôle segmenté dans un cadre commun ; le segment actif est bleu plein.
- **Fond de carte :** segment actif encre.
- **Badges :** non cliquables, coins 6px, toujours avec leur libellé. Ce qui est courant (« 1 place », « Standard », implantation) est neutre ; ce qui distingue une place ressort : « La plus proche » en bleu plein, « 2 places » et plus en encre, « Place élargie » en turquoise, signalisation en vert ou ambre.

### Cards / Containers
La carte de place met l'adresse à gauche, la distance en pastille et le temps à pied à droite, puis les badges. La première de la liste porte le badge « La plus proche » et une distance en bleu plein, sans bordure propre : la bordure bleue reste à la sélection. Survol : liseré bleu et ombre légère. Sélection : bordure bleue, fond bleuté, anneau, et détails dépliés sous un filet. Un bouton invisible couvre la carte et porte le focus.

### Inputs / Fields
Champ de recherche à loupe, bordure contrôle, coins 12px ; la bordure passe au bleu au focus. Les suggestions se déplient en liste flottante, l'option active sur voile bleu.

### Navigation
La pastille Carte / Liste (mobile) est encre ; le segment actif devient blanc. Son focus est blanc.

### Feedback
Messages en bandeau (information, avertissement, erreur), « Aucune adresse trouvée » sous le champ pendant la frappe, toast encre en bas, état vide centré avec icône, squelettes scintillants pendant le chargement.

### Focus
Anneau de 3px bleu, décalé de 2px ; tracé à l'intérieur de la carte. En couleurs forcées, anneau et états actifs passent aux couleurs du système. Le mouvement réduit coupe animations et transitions.

## Do's and Don'ts

Ces règles décrivent le système en place.

### Do:
- **Do** garder le texte à au moins 4,5:1 et les bordures de contrôles à au moins 3:1.
- **Do** écrire les tailles de texte en `rem`, à partir de `0.8rem`.
- **Do** donner au moins 44 × 44px aux cibles tactiles sous 900 px et avec un pointeur grossier.
- **Do** doubler la couleur d'un libellé ou d'une forme : badge écrit, aiguille pleine au nord et creuse au sud.
- **Do** définir couleurs, ombres et empilement dans `:root` et réutiliser la variable qui a déjà le rôle.
- **Do** prévoir le mouvement réduit et les couleurs forcées pour tout nouvel état.

### Don't:
- **Don't** employer le turquoise pour autre chose qu'une place élargie.
- **Don't** utiliser `filet-leger` comme seul bord d'un champ ou d'un bouton.
- **Don't** retirer l'anneau de focus visible.
- **Don't** utiliser d'identifiant CSS ni `!important`.
- **Don't** rendre translucide un fond qui porte des liens au-dessus des tuiles.
