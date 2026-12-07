---
name: MoMo-HR · Fintech HR Day
description: Évaluation entre collègues : page de vote événementielle et console RH / Admin IT au standard Stripe / Linear.
colors:
  momo-yellow: "#ffcc00"
  momo-yellow-hover: "#f5c400"
  navy: "#0a3a85"
  night: "#00466b"
  ink: "#0d1b2a"
  muted: "#5d6877"
  ground: "#f4f5f7"
  surface: "#ffffff"
  subtle: "#f8f9fb"
  line: "#e3e6eb"
  field-border: "#d4d9e0"
  wash: "#eef3fb"
  axis-target: "#a3abb6"
  ok: "#1fa463"
  ok-ink: "#0f6b3c"
  bad: "#b8246a"
  stage-petrol: "#004f70"
  stage-deep: "#001e4a"
  mist: "#bcd2e4"
typography:
  console-title:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  console-section:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    letterSpacing: "-0.01em"
  console-figure:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.02em"
  console-body:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  console-meta:
    fontFamily: "Inter Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
  brand:
    fontFamily: "Montserrat Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 800
  stage-display:
    fontFamily: "Montserrat Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.6rem, 9vw, 6rem)"
    fontWeight: 800
    lineHeight: 0.9
    letterSpacing: "-0.02em"
rounded:
  sm: "6px"
  md: "8px"
  card: "12px"
  stage-control: "14px"
  pill: "9999px"
spacing:
  row: "10px"
  card-pad: "20px"
  gap: "16px"
  page-x: "32px"
components:
  button-primary:
    backgroundColor: "{colors.momo-yellow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "36px"
    padding: "0 14px"
  button-primary-hover:
    backgroundColor: "{colors.momo-yellow-hover}"
  button-quiet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "36px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "36px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "{spacing.card-pad}"
  nav-item-active:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.navy}"
    rounded: "{rounded.sm}"
    height: "32px"
  status-pill:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "24px"
  stage-button:
    backgroundColor: "{colors.momo-yellow}"
    textColor: "{colors.ink}"
    rounded: "{rounded.stage-control}"
    padding: "14px 24px"
---

# Design System: MoMo-HR · Fintech HR Day

## Overview

Deux mondes, un seul jaune + bleu MoMo (engagement de marque obligatoire).

**La console RH / Admin IT** (`.staff`, `src/views/admin`) est le tableau de bord standard du secteur, joué droit, au niveau de finition de Stripe et Linear : fond gris froid, cartes blanches bordées, typographie Inter, données en bleu, jaune réservé. Choisie par l'utilisateur dans une manche de directions (« Le classique »). Elle est calme, centrée sur les données, sans thème décoratif. Usage : bureau, ordinateur, suivi quotidien.

**La scène de vote** (`.stage`, `src/views/vote`, connexion RH) reprend le visuel fourni « Fintech HR Day — It's All About You » : cadre jaune plein, scène bleu pétrole → marine, bandeau de cercles et logos (`public/img/head.jpg`), titres jaunes massifs. Mobile d'abord, une décision par écran.

## Colors

### Primary
- **Jaune MoMo** `#ffcc00` : action principale (« Copier le lien », Ajouter, Créer), tuile de marque, premier du classement (pastille #1 et sa barre). Sur la scène de vote : cadre, titres, score choisi.

### Secondary
- **Bleu MoMo (navy)** `#0a3a85` : la seule teinte d'interaction et de données de la console : liens, élément de menu actif (sur `wash` `#eef3fb`), courbes, barres, anneau de focus.

### Neutral
- Console : `ground` `#f4f5f7`, `surface` blanc, `subtle` `#f8f9fb` (en-têtes de tableau, survol), `line` `#e3e6eb`, bordure de champ `#d4d9e0`, texte `ink` `#0d1b2a`, secondaire `muted` `#5d6877` (≥ 4,5:1 sur blanc et sur le fond).
- Scène : dégradé `#004f70` → `#001e4a`, texte secondaire `mist` `#bcd2e4`.
- États : `ok` `#1fa463` (points, icônes), `ok-ink` `#0f6b3c` (texte sur teinte claire), `bad` `#b8246a`.

### Named Rules
- **Un seul meneur jaune.** Dans le contenu de la console, le jaune n'apparaît que sur l'action principale, la marque et le #1. Aucune barre, pastille, avatar ou bandeau jaune ailleurs.
- **Une teinte de données.** Courbes et barres en navy ; la ligne d'objectif en `#a3abb6` pointillé.

## Typography

- Console : **Inter Variable**, auto-hébergée. Titre de page 24/600 (−0,02em), titre de section 15/600, chiffre clé 28/600 en chiffres tabulaires, corps 14/400, méta 12–13/500 en `muted`.
- Marque : « MoMo-HR » en **Montserrat** 800, à côté de l'icône MoMo.
- Scène : **Montserrat** 800 en capitales jaunes, au plus 6rem, avec une ombre portée douce ; corps 500.
- Chiffres en `font-variant-numeric: tabular-nums` (`.num`). Typographie française : espace insécable avant ? ! : % et dans « ».

## Layout

- Console : barre latérale de 248px (marque, navigation groupée Pilotage / Gestion / Administration, utilisateur), barre du haut de 56px (recherche Ctrl+K, « Page de vote »), contenu limité à 1180px.
- Accueil : le sondage est le titre de page (statut, dates, compte à rebours, lien + « Copier le lien ») ; puis 4 chiffres clés ; la courbe de participation pleine largeur ; Classement et Moyenne par critère côte à côte ; Votes récents et Pas encore voté.
- En dessous de 1024px, la barre latérale devient un tiroir ; les grilles passent en une colonne, les chiffres clés en 2×2.
- Scène : sur téléphone, colonne de 36rem avec l'action en bas sous le pouce ; sur desktop, les écrans principaux sont centrés comme le visuel, avec le bouton à côté du champ.

## Elevation & Depth

Console plate : les cartes ont une bordure de 1px et aucune ombre. Les ombres sont réservées aux couches flottantes : liste de recherche, tiroir, toasts, infobulle du graphique (`0 16px 40px -12px rgb(13 27 42 / .25)`). Le bouton jaune a un liseré intérieur bas (`inset 0 -1px 0 rgb(0 0 0 / .12)`).

## Shapes

Cartes 12px, champs et boutons 8px, éléments de menu 6px, pastilles et avatars ronds. Sur la scène, contrôles à 14px.

## Components

### Buttons
`btn-primary` (jaune, 36px), `btn-quiet` (blanc, bordure `#d4d9e0`), `btn-danger` (texte `bad`), `btn-icon` (32px, survol `subtle`). Une seule action jaune par zone.

### Chips
`StatusPill` : pastille blanche bordée avec un point d'état (Ouvert vert, Programmé navy, Clôturé gris). Les rôles d'accès sont en teinte (`wash`/navy pour IT).

### Cards / Containers
`.panel` : blanc, bordure `line`, rayon 12px ; en-tête de carte avec un filet bas, titre `h-sec` et lien « Voir tout » en navy.

### Inputs / Fields
`.field` : 36px, bordure `#d4d9e0`, focus navy avec un anneau à 15 %. Les listes déroulantes ont un chevron dessiné ; la croix de recherche et l'autoremplissage sont recolorés.

### Navigation
Les éléments de menu font 32px, avec une icône de 17px à trait 1,75. L'élément actif est en `wash` + navy. Recherche globale : combobox Ctrl+K ou /, qui cherche personnes, sondages et pages.

### Participation chart
`ParticipationChart` : courbe en escalier des votes cumulés, aire navy à 16 % → 0, objectif en pointillé, repère « Maintenant », point final navy cerclé de blanc, valeur du moment affichée au-dessus. Le survol montre la date et le nombre de votes.

### Avatars
`Avatar` : initiales sur l'une de quatre teintes froides, choisie à partir du nom.

## Do's and Don'ts

### Do:
- Garder le sondage comme titre de l'accueil et la valeur du moment visible.
- Réutiliser `PageHeader`, `.panel`, `.table-x`, `StatusPill`, `Avatar`, `StateError` pour toute nouvelle page RH.
- Afficher un état de chargement, un état vide et une erreur avec « Réessayer » sur chaque page.

### Don't:
- Ne pas ajouter de jaune décoratif dans la console (barres, avatars, bandeaux).
- Ne pas mettre d'ombre sur les cartes, ni d'ombre + bordure ensemble.
- Ne pas importer la scène de vote (dégradés, titres jaunes géants) dans la console, ni l'inverse.
- Ne pas mettre de surtitre (kicker) au-dessus d'un titre.
