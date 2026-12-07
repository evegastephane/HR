---
version: 1
slug: "evaluation-src-views-admin-dashboard-vue"
primary_target: "evaluation/src/views/admin/Dashboard.vue"
related_targets: ["evaluation/src/views/admin/AdminLayout.vue","evaluation/src/views/admin","evaluation/src/components/staff"]
---

# Espace RH / Admin IT (console)

Mode : Operate. Visiteurs : RH et Admin IT, au bureau sur ordinateur pour le suivi quotidien, parfois sur téléphone.
Contraintes : jaune MoMo + bleu obligatoires ; anglais par défaut avec bascule FR ; données réelles du sondage, jamais de chiffres inventés ; la page de vote des employés garde son propre univers (visuel Fintech HR Day, confirmé le 7 déc. 2026).
Choix de l'utilisateur (7 déc. 2026) : remplacer « Le classique » par la dynamique de MMC-Qr (« Signalétique MoMo »), mêmes couleurs et agencements mais plus épurée, avec la coque d'admin de Shopify (barre latérale repliable en rail d'icônes, recherche Ctrl K, contenu sur une feuille arrondie, Paramètres en panneau secondaire « < Paramètres »), animations Motion (Framer Motion pour Vue), texte 12–13px, titres 14–15px au plus.
Moment mémorable : la barre latérale qui se replie en rail pendant que le panneau Paramètres glisse à sa place, sans saut de mise en page.

## Direction contract

THESIS: La console est un panneau de signalétique MoMo posé dans un cadre bleu : la barre bleue oriente, le jaune dit « vous êtes ici » et « agir », le travail se fait sur une feuille claire. Elle refuse le tableau de bord gris générique de « Le classique » (Inter, gros chiffres, cartes ombrées).

OWN-WORLD: Cadre et barre latérale bleu MoMo #004F71 ; élément actif en bleu profond #003A54 avec tuile jaune #FFCB05 qui glisse d'un lien à l'autre ; feuille de contenu #F3F6F7 aux coins hauts arrondis 12px ; panneaux blancs à filet 1px #D6E0E5 sans ombre, rayon 8px ; Overpass 12–13px, titres 14–15px, chiffres en Overpass Mono ; action principale = panneau jaune avec flèche dans une tuile bleue ; pictogrammes au trait 1,75.

STORY: La RH ouvre la console et voit en un écran l'état du sondage actif (votes reçus, participation, personnes à relancer, classement provisoire) ; elle le termine d'un clic, replie la barre pour gagner de la place, saute partout avec Ctrl K et règle langue et profil dans Paramètres sans perdre le fil.

FIRST VIEWPORT: À gauche, la barre bleue de 240px : marque, recherche Ctrl K, Accueil, Classement, Sondages, Employés, puis Administration pour l'IT (Votes, Accès, Journal) ; en bas, Page de vote, Paramètres et le compte. À droite, la feuille claire : ligne de titre (tuile bleue, nom du sondage en 15px, statut, dates, compte à rebours) avec « Copier le lien » et le panneau jaune « Terminer le vote » ; une bande de chiffres clés découpée par des filets ; Classement provisoire et Personnes à relancer côte à côte ; la courbe de participation dessous. Interaction signature : repli de la barre en rail de 60px et entrée du panneau Paramètres ; grammaire de mouvement 150–300 ms, courbe cubic-bezier(0.16, 1, 0.3, 1), sans rebond.

FORM: épinglée par l'utilisateur (MMC-Qr « Signalétique MoMo » + coque d'admin Shopify) ; pas de tirage, la brève fixe le monde ; graine : aucune (direction imposée).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
