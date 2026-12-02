# Design — Fintech HR Day

Direction imposée par l'utilisateur : le visuel « FINTECH HR DAY — It's All About You » (MoMo from MTN). Bandeau utilisé dans l'app : `evaluation/public/img/head.jpg` (haut du visuel : cercles + logos).

## Monde
Un cadre jaune MoMo plein entoure une scène bleu nuit profond (bleu pétrole → bleu marine). En haut, la frise de cercles et les logos MoMo / Live Inspired, à leurs proportions, centrés, bords fondus dans le bleu. En bas à droite, une trame de points. Titres jaunes massifs avec une ombre portée douce, accents en blanc. Le slogan « It's All About You » est encadré de deux filets blancs, comme sur le visuel.

## Couleurs (tokens dans `src/style.css`)
- `momo` #FFCC00 : cadre, titres, action principale, score choisi.
- Scène votant : dégradé #004F70 → #001E4A (calé sur le bas du bandeau), halo `navy` #0A3A85 en bas à droite.
- `ink` #0B2A45 : texte sur jaune ou clair. `mist` #BCD2E4 : texte secondaire sur bleu (jamais de gris neutre).
- États : `ok` #1FA463, `bad` #B8246A, `violet` #6B5BD2 pour points, barres et icônes ; sur fond teinté clair, texte en `ok-ink` #0F6B3C / `violet-ink` #4A3BB0 (contraste ≥ 4,5:1).
- Espace RH/IT : `paper` #F7F5EE, `line` #E3DED0, `muted` #5B6B7C, barre latérale `night` #00466B, jaune réservé au primaire et à l'élément actif.

## Typographie
Montserrat Variable (auto-hébergée). Titres 800, majuscules pour les grands titres du parcours votant (max 6rem sur desktop). Corps 500. Chiffres tabulaires (`.num`). Typographie française : espace insécable avant ? ! : % et à l'intérieur des guillemets « ».

## Composants
- `StageHeader` : bandeau du visuel, partagé par le vote et la connexion RH.
- Bouton primaire : jaune, texte encre, rayon 14px, ombre douce. Sur téléphone il attend en bas de l'écran ; sur desktop il suit le contenu (à côté du champ email).
- `ScorePicker` : 5 cases numérotées 1 à 5, la case choisie en jaune, les précédentes teintées ; libellé « Insuffisant → Excellent ». `ScoreBadge` côté RH : « 4,3/5 » + barre jaune.
- `StateError` : erreur de chargement avec « Réessayer », sur toutes les pages RH.
- Champs, listes déroulantes, recherche, autoremplissage et sélection de texte sont stylés aux couleurs du projet.
- Mouvement : une seule transition latérale entre étapes (ease-out), l'étape qui sort n'accepte plus de clic ; désactivée en `prefers-reduced-motion`.
