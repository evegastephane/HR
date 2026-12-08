# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Vue 3 + Vite + TypeScript, Vue Router, Tailwind CSS v4, Motion pour Vue (`motion-v`, le moteur de Framer Motion) pour les animations. Données et authentification : Firebase (Authentication email + mot de passe, Cloud Firestore). Hébergement : Vercel (hr-lac-rho.vercel.app), SPA. Sans configuration Firebase, l'app tourne en mode démo (données dans le navigateur).

## Users
- **Employé** : reçoit le lien du sondage actif, souvent sur téléphone, entre deux tâches. Il saisit son email professionnel puis remplit le formulaire. Il ne voit jamais les résultats.
- **RH** : pilote les sondages. Accueil, Classement, Sondages, Employés, Paramètres.
- **Admin IT** : administre l'outil. Tout ce que fait le RH, plus Votes (qui a voté, suppression d'un vote pour revoter), Accès (profils RH ou Admin, temporaires ou permanents), Journal, documentation technique et documents de support.

## Product Purpose
Élire le meilleur employé à chaque campagne ; d'une édition à l'autre, seuls les critères et la liste du personnel changent. Deux types de sondage : trimestriel (une personne choisie parmi les votables, notée de 1 à 5 sur chaque critère, points cumulés) et annuel (meilleur employé de l'année parmi les nommés du RH, meilleur département ; 1 vote = 1 point).

## Operating Context
Les RH importent la liste des employés (nom, email, département, tous obligatoires ; le département se choisit dans la liste fixe des 13 départements de l'entreprise) à la main ou depuis Excel, CSV ou Google Sheets, créent un sondage (nom, dates et heures, critères, personnes votables, récapitulatif, « Envoyer »), puis diffusent le lien. Le votant suit un parcours pas à pas : email, choix du collègue, un critère par écran, récapitulatif, envoi définitif. Un seul sondage actif à la fois.

## Capabilities and Constraints
- L'email du votant doit exister dans la liste du personnel ; un email ne vote qu'une fois par sondage, sans code.
- Pouvoir voter et pouvoir être voté sont deux droits distincts : les directeurs ne reçoivent jamais de votes, le RH peut exclure d'autres personnes.
- On ne vote ni pour soi-même ni pour son propre département.
- Vote nominatif : les RH voient qui a voté pour qui.
- Score trimestriel = total des points cumulés, pas de moyenne. Égalité : d'abord les points, puis le nombre de votants.
- Le sondage se ferme seul à l'heure prévue ; « Terminer le vote » le ferme avant. Une fois publié, seule l'heure de clôture reste modifiable.
- Sondage annuel : le RH peut mettre une photo à chaque nommé (étape « Nommés » ou page du sondage, modifiable même après les premiers votes) ; le votant la voit à côté du nom. Photo rattachée à l'employé, réutilisée d'un sondage à l'autre, stockée dans Firestore (pas de Cloud Storage, coût zéro).
- Relance = simple liste des non-votants, sans envoi automatique.
- Interface en anglais par défaut, bascule français.
- Coût zéro : offres gratuites Vercel et Firebase.

## Brand Commitments
- Événement « Fintech HR Day — It's All About You » (MoMo from MTN). Le visuel fourni par l'utilisateur est le fond de la page de vote, qui garde cet univers (confirmé le 7 déc. 2026).
- Jaune MoMo + bleu obligatoires sur toutes les surfaces, espace RH/IT compris.
- Style de l'espace RH/IT (choix de l'utilisateur, 7 déc. 2026, remplace « Le classique » du 2 déc.) : la dynamique de MMC-Qr (« Signalétique MoMo »), mêmes couleurs et agencements mais plus épurée, coque d'admin inspirée de Shopify (barre latérale repliable en rail d'icônes, recherche Ctrl K, Paramètres en panneau secondaire), transitions fluides, texte 12–13px et titres 14–15px au plus.

## Evidence on Hand
Pictogramme MoMo officiel (`public/img/momo-icon.png`) et bandeau du visuel de l'événement (`public/img/head.jpg`). Cahier des charges du 7 déc. 2026. Aucune donnée réelle : ne pas inventer de nom d'entreprise ni de chiffres.

## Product Principles
- Voter doit prendre moins d'une minute, sur téléphone, sans compte.
- Une décision par écran pour le votant.
- Les RH voient la réponse (qui a voté, qui est en tête, qui relancer) sans chercher.
- Chaque action sensible (suppression, fin de vote, accès) est tracée.
