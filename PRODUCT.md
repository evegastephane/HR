# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Vue 3 + Vite + TypeScript, Vue Router, Tailwind CSS v4 (choix de l'utilisateur). Données et authentification : Supabase (offre gratuite). Hébergement : Vercel Hobby (gratuit), SPA.

## Users
- **Votant** : un employé qui reçoit un lien de sondage, souvent sur téléphone, entre deux tâches. Il s'identifie par son email, choisit un collègue et le note.
- **RH** : gère les employés, les sondages et leurs critères, suit la participation et les meilleures notes. Peut ajouter ou retirer des Admin IT.
- **Admin IT** : tout ce que fait RH, plus gestion des comptes RH, réinitialisation de votes, journal d'actions et paramètres.

## Product Purpose
Évaluation entre collègues, simple et rapide : un vote par personne et par sondage, des critères notés de 1 à 5 étoiles (ex. ponctualité, respect), pour que les RH repèrent les employés les mieux évalués.

## Operating Context
Les RH importent la liste des employés (nom + email) manuellement ou depuis un CSV / Google Sheets, créent un sondage avec 5 à 6 critères, puis diffusent le lien. Le votant suit un parcours pas à pas : email → recherche du collègue → un critère par écran → récapitulatif → soumission définitive.

## Capabilities and Constraints
- L'email du votant doit exister dans la liste des employés.
- Un seul vote par votant et par sondage ; on ne peut pas se noter soi-même.
- Critères ajoutables / supprimables par sondage.
- Interface entièrement en français.
- Coût zéro : limites des offres gratuites Vercel et Supabase.

## Brand Commitments
- Événement « Fintech HR Day — It's All About You » (MoMo from MTN). Le visuel fourni par l'utilisateur est le fond de la page de vote.
- Jaune MoMo + bleu obligatoires sur toutes les surfaces, espace RH/IT compris (confirmé par l'utilisateur).
- Espace RH/IT utilisé au bureau, sur ordinateur, pour le suivi quotidien. L'utilisateur le trouvait trop fade, générique, pas assez visuel : il veut choisir lui-même le style parmi des propositions.
- Style choisi pour l'espace RH/IT (2 déc. 2026) : « Le classique », le tableau de bord standard du secteur, au niveau de finition de Stripe (tableau de bord) et de Linear. Préférence durable : ne pas le remplacer par un thème décoratif.

## Evidence on Hand
Aucun logo, nom de marque ni donnée réelle fournis. Ne pas inventer de nom d'entreprise ni de chiffres.

## Product Principles
- Voter doit prendre moins d'une minute, sur téléphone, sans compte.
- Une décision par écran pour le votant.
- Les RH voient la réponse (qui a voté, qui est en tête) sans chercher.
- Chaque action sensible (suppression, réinitialisation) est tracée.
