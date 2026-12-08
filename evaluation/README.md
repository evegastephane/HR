# Fintech HR Day — Évaluation des collègues

Application Vue 3 + Tailwind CSS. Les données et la connexion sont dans Firebase (Firestore + Authentication) et le site est hébergé sur Vercel. Les deux sont gratuits.

- **Page de vote** : `/` (le sondage ouvert) ou `/s/<id>`. L'employé saisit son email, choisit un collègue, le note de 1 à 5 étoiles sur chaque critère, puis valide un récapitulatif. Il ne peut voter qu'une fois par sondage.
- **Espace RH / Admin IT** : `/admin`.

## 1. Essayer tout de suite (mode démo)

```powershell
cd evaluation
npm install
npm run dev
```

Ouvrez http://localhost:5173. Sans configuration Firebase, l'application tourne en **mode démo** : les données restent dans le navigateur, avec des employés d'exemple.
- Pour voter : `sandrine.ewane@exemple.com` (ou n'importe quel email de la liste Employés).
- Espace RH : http://localhost:5173/admin, avec `rh@exemple.com` (RH) ou `it@exemple.com` (Admin IT).

## 2. Créer le projet Firebase (gratuit, offre Spark)

1. Sur https://console.firebase.google.com, cliquez sur **Créer un projet** (Google Analytics n'est pas nécessaire).
2. **Authentication** > **Commencer** > onglet **Mode de connexion** : activez **Adresse e-mail/Mot de passe**.
3. **Firestore Database** > **Créer une base de données** : mode **production**, région en Europe (par ex. `eur3` ou `europe-west1`).
4. **Firestore** > onglet **Règles** : collez tout le contenu de `firebase/firestore.rules`, puis **Publier**.
5. **Firestore** > onglet **Données** : créez le premier accès Admin IT.
   - **Démarrer une collection** : `staff`
   - **ID du document** : votre email, en minuscules
   - Champ `role` (type string) = `it`
6. **Paramètres du projet** (roue dentée) > **Général** > **Vos applications** > icône **Web `</>`** : enregistrez une application, puis copiez `apiKey`, `authDomain`, `projectId` et `appId`.
7. **Authentication** > **Paramètres** > **Domaines autorisés** : ajoutez le domaine de votre site Vercel (par ex. `votre-site.vercel.app`).
8. Pour travailler en local, créez `evaluation/.env.local` sur le modèle de `.env.example`.

**Connexion à l'espace RH** (`/admin/connexion`) : email + mot de passe.
- **Première connexion** : la personne doit d'abord être ajoutée dans **Accès** par un Admin IT, ou dans la collection `staff` pour le tout premier. Elle clique ensuite sur « Créer mon mot de passe », puis confirme son email avec le lien reçu.
- **Mot de passe oublié** : Firebase envoie un lien vers sa propre page pour choisir un nouveau mot de passe, puis renvoie vers la connexion.
- Limites de l'offre gratuite Firebase : environ 150 emails de réinitialisation et 1 000 emails de vérification par jour.

## 3. Mettre en ligne sur Vercel (gratuit)

1. Envoyez le dossier `evaluation` sur GitHub (un nouveau dépôt).
2. Sur https://vercel.com, cliquez sur **Add New**, puis **Project**, et importez le dépôt.
   Si le dépôt contient aussi d'autres dossiers, mettez `evaluation` comme *Root Directory*. Vite est détecté tout seul.
3. Dans **Environment Variables**, ajoutez en type *Config* `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` et `VITE_FIREBASE_APP_ID`. Ces valeurs sont publiques par conception ; la sécurité vient des règles Firestore.
4. Cliquez sur **Deploy**. Partagez ensuite l'adresse du site : c'est le lien de vote.

## Rôles

| | RH | Admin IT |
|---|---|---|
| Employés : ajout, import CSV ou Google Sheets, désactivation | ✓ | ✓ |
| Sondages et critères | ✓ | ✓ |
| Classement, votes, fiche employé | ✓ | ✓ |
| Ajouter ou retirer des **Admin IT** | ✓ | ✓ |
| Ajouter ou retirer des **RH** | | ✓ |
| Réinitialiser un vote, Journal, Paramètres et export complet | | ✓ |

## Import Google Sheets

La première ligne doit contenir les colonnes `Nom` (ou `Prénom` et `Nom`) et `Email`. La colonne `Service` est facultative.
Partagez la feuille avec l'option « Tous les utilisateurs disposant du lien », puis collez son lien dans **Employés**, onglet **Importer une liste**. Vous pouvez aussi la télécharger en CSV et importer le fichier.

## Sécurité

- Les règles `firebase/firestore.rules` protègent les données : seuls les emails **vérifiés** présents dans `staff` voient et modifient les données RH ; le journal n'est lisible que par l'IT.
- **Photos des nommés** (sondage annuel) : le RH les ajoute à l'étape « Nommés » de l'assistant ou sur la page du sondage (toujours modifiables, même après les premiers votes). Elles sont recadrées en carré (720 × 720 px) et compressées dans le navigateur (≈ 50 à 150 Ko), puis affichées en grand sur la page de vote, un nommé par ligne, puis stockées dans Firestore (`photos/{id de l'employé}`) : pas de Cloud Storage, donc toujours gratuit. Le votant les lit une par une, sans pouvoir les lister. **Après une mise à jour qui touche `firebase/firestore.rules`, recollez les règles dans la console Firebase**, sinon l'ajout de photo est refusé.
- Le votant n'a pas de compte. Il ne voit que l'annuaire (nom + service, sans email) et vérifie son propre email par correspondance exacte. Un vote n'est accepté que si l'email existe, que le sondage est ouvert, que la personne évaluée est éligible et qu'il n'y a pas déjà de vote : le second est refusé par les règles.
- Le verrou « sondage modifiable seulement sans vote », les dates d'ouverture et de fermeture et le journal sont appliqués par l'application. Les règles vérifient seulement que le sondage est actif. Sans Cloud Functions (offre payante), ces points ne sont pas garantis côté serveur.
- Limite connue : l'identité du votant repose seulement sur son email. Quelqu'un qui connaît l'email d'un collègue peut voter à sa place.
