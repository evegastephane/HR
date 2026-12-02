---
version: 1
slug: "evaluation-src-views-admin-dashboard-vue"
primary_target: "evaluation/src/views/admin/Dashboard.vue"
related_targets: ["evaluation/src/views/admin/AdminLayout.vue","evaluation/src/views/admin"]
---

# Espace RH / Admin IT (console)

Mode : Operate. Visiteurs : équipe RH et Admin IT, au bureau, sur ordinateur, suivi quotidien (participation, relances, classement, sondages, employés).
Contraintes : jaune MoMo + bleu obligatoires ; français ; données réelles du sondage (jamais de chiffres inventés) ; la page de vote garde son propre univers (visuel Fintech HR Day).
Choix de l'utilisateur : « Le classique » (standard du secteur, porte de sortie de la manche de directions), au niveau de finition de Stripe (tableau de bord) et Linear.
Moment mémorable : la courbe de participation du sondage ouvert, lisible en un coup d'œil, avec la valeur du moment.

## Direction contract

THESIS: La console RH est le tableau de bord standard joué droit, au niveau Stripe / Linear : calme, centré sur les données. Elle refuse le mélange papier crème / blocs bleu nuit de l'ancienne version et tout gadget thématique.

OWN-WORLD: Fond gris froid clair, cartes blanches bordées 1px (rayon 12px), police UI Inter, bleu MoMo comme seule teinte d'interaction et de données, jaune MoMo pour l'action principale, la marque et le premier du classement ; statuts en pastilles à point ; avatars à initiales ; icônes fines 1,75px.

STORY: La RH ouvre la console, voit en un écran comment avance le sondage ouvert (courbe de participation, chiffres clés, meneurs, moyennes par critère), qui doit encore voter, et saute n'importe où grâce à la recherche.

FIRST VIEWPORT: Barre latérale à gauche (marque, navigation groupée, utilisateur). Barre du haut : recherche (Ctrl+K). Page : ligne de titre avec le sondage, son statut, ses dates et « Copier le lien » ; rangée de quatre chiffres clés ; carte pleine largeur de la courbe de participation ; puis Classement et Moyenne par critère côte à côte.

FORM: canon (porte de sortie), références Stripe Dashboard + Linear ; graine c921c70c.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
