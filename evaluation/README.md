# Fintech HR Day — Évaluation des collègues

Application Vue 3 + Tailwind CSS. Les données sont dans Supabase et le site est hébergé sur Vercel. Les deux sont gratuits.

- **Page de vote** : `/` (le sondage ouvert) ou `/s/<id>`. L'employé saisit son email, choisit un collègue, le note de 1 à 5 étoiles sur chaque critère, puis valide un récapitulatif. Il ne peut voter qu'une fois par sondage.
- **Espace RH / Admin IT** : `/admin`.

## 1. Essayer tout de suite (mode démo)

```powershell
cd evaluation
npm install
npm run dev
```

Ouvrez http://localhost:5173. Sans Supabase, l'application tourne en **mode démo** : les données restent dans le navigateur, avec des employés d'exemple.
- Pour voter : `sandrine.ewane@exemple.com` (ou n'importe quel email de la liste Employés).
- Espace RH : http://localhost:5173/admin, avec `rh@exemple.com` (RH) ou `it@exemple.com` (Admin IT).

## 2. Créer la base Supabase (gratuit)

1. Créez un compte sur https://supabase.com, puis cliquez sur **New project**.
2. Ouvrez **SQL Editor**, puis **New query**. Collez tout le contenu de `supabase/schema.sql` et cliquez sur **Run**.
3. Dans le même éditeur, créez le premier Admin IT avec **votre** email :
   ```sql
   insert into staff(email, role, added_by) values ('votre.email@entreprise.com', 'it', 'setup');
   ```
4. Ouvrez **Authentication**, puis **URL Configuration** :
   - *Site URL* : l'adresse Vercel du site (étape 3), par exemple `https://hr-day.vercel.app`.
   - *Redirect URLs* : ajoutez `http://localhost:5173/**` et `https://hr-day.vercel.app/**`.
5. Ouvrez **Project Settings**, puis **API**, et copiez **Project URL** et la clé **anon public**.
6. Dans le dossier `evaluation`, créez un fichier `.env.local` :
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```

La connexion à l'espace RH se fait par **code à usage unique (OTP)** : on saisit son email, on reçoit un code par email et on le tape dans l'application. Seuls les emails présents dans la page **Accès** voient les données.

Pour que l'email contienne le code (et pas seulement un lien), dans Supabase > **Authentication** > **Emails**, modifiez les modèles **Magic Link** et **Confirm signup** pour y mettre `{{ .Token }}`, par exemple :

```html
<h2>Votre code MoMo HR</h2>
<p>Saisissez ce code pour vous connecter :</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
<p>Il expire dans une heure. Si vous n'avez rien demandé, ignorez cet email.</p>
```

Si l'erreur « permission denied for table … » apparaît, relancez la partie « Droits d'accès aux tables » de `supabase/schema.sql`.

## 3. Mettre en ligne sur Vercel (gratuit)

1. Envoyez le dossier `evaluation` sur GitHub (un nouveau dépôt).
2. Sur https://vercel.com, cliquez sur **Add New**, puis **Project**, et importez le dépôt.
   Si le dépôt contient aussi d'autres dossiers, mettez `evaluation` comme *Root Directory*. Vite est détecté tout seul.
3. Dans **Environment Variables**, ajoutez `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.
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

- Le votant n'a pas de compte. Il passe par 4 fonctions SQL (`check_voter`, `search_employees`, `submit_vote`, etc.) qui vérifient l'email, empêchent un second vote et empêchent de se noter soi-même.
- Toutes les tables sont protégées par RLS (Row Level Security).
- Le journal se remplit automatiquement grâce à des triggers en base.
- Limite connue : l'identité du votant repose seulement sur son email. Quelqu'un qui connaît l'email d'un collègue peut voter à sa place.
