<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue'
import { useRouter } from 'vue-router'
import { motion } from 'motion-v'
import { api, downloadCsv, firebaseProject, loadSnapshot, refreshSession, roleLabel, session } from '../../lib/api'
import { pickLabel } from '../../lib/annual'
import { settingsSections } from '../../lib/nav'
import { attempt, toast } from '../../lib/toast'
import { lang, t, type Lang } from '../../lib/i18n'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import SignTile from '../../components/staff/SignTile.vue'
import StatStrip from '../../components/staff/StatStrip.vue'

const props = defineProps<{ section: string }>()
const router = useRouter()

const sections = computed(() => settingsSections(session.role))
const current = computed(() => sections.value.find(s => s.id === props.section))
// unknown or IT-only section: back to the profile
watchEffect(() => {
  if (session.role && !current.value) router.replace('/admin/parametres/profil')
})
const DESCRIPTION = computed<Record<string, string>>(() => ({
  profil: t('Your name and your account.', 'Votre nom et votre compte.'),
  langue: t('The language of the whole app, for you.', 'La langue de toute l’application, pour vous.'),
  guide: t('From the staff list to the ranking, in five steps.', 'De la liste du personnel au classement, en cinq étapes.'),
  documentation: t('How the app is built, where the data lives, how to deploy it.', 'Comment l’application est construite, où vivent les données, comment la déployer.'),
  support: t('Templates, exports and useful links.', 'Modèles, exports et liens utiles.'),
}))

// ---------- profile ----------
const first = ref('')
const last = ref('')
watch(() => [session.firstName, session.lastName], ([f, l]) => { first.value = f; last.value = l }, { immediate: true })
const dirty = computed(() => first.value.trim() !== session.firstName || last.value.trim() !== session.lastName)
const saving = ref(false)
async function saveProfile() {
  if (!session.email) return
  saving.value = true
  if (await attempt(() => api.update('staff', { email: session.email! }, { first_name: first.value.trim() || null, last_name: last.value.trim() || null }),
    t('Profile saved', 'Profil enregistré'))) await refreshSession()
  saving.value = false
}
async function passwordLink() {
  if (!session.email) return
  if (api.demo) return toast(t('Demo mode: no email is sent.', 'Mode démo : aucun email n’est envoyé.'))
  await attempt(() => api.sendPasswordReset(session.email!), t('Link sent to {e}', 'Lien envoyé à {e}', { e: session.email }))
}

// ---------- language ----------
const LANGS: { value: Lang; name: string; sample: string }[] = [
  { value: 'en', name: 'English', sample: 'Votes received · Not voted yet' },
  { value: 'fr', name: 'Français', sample: 'Votes reçus · Pas encore voté' },
]
function setLang(v: Lang) {
  if (lang.value === v) return
  lang.value = v
  toast(t('The app is now in English', 'L’application est maintenant en français'))
}

// ---------- technical documentation ----------
const counts = ref<{ label: string; value: number }[]>([])
const countsError = ref('')
const countsLoading = ref(false)
async function loadCounts() {
  countsLoading.value = true
  try {
    const s = await loadSnapshot()
    counts.value = [
      { label: t('Employees', 'Employés'), value: s.employees.length },
      { label: t('Surveys', 'Sondages'), value: s.surveys.length },
      { label: t('Criteria', 'Critères'), value: s.criteria.length },
      { label: 'Votes', value: s.votes.length },
      { label: t('Scores', 'Notes'), value: s.scores.length },
    ]
    countsError.value = ''
  } catch (e: any) {
    countsError.value = e?.message || t('Network error.', 'Erreur réseau.')
  } finally {
    countsLoading.value = false
  }
}
watch(() => props.section, s => { if (s === 'documentation' && !counts.value.length) loadCounts() }, { immediate: true })
const backend = computed(() => (api.demo ? t('Local demo (this browser)', 'Démo locale (ce navigateur)') : `Firebase · ${firebaseProject}`))

async function exportScores() {
  await attempt(async () => {
    const s = await loadSnapshot()
    const emp = new Map(s.employees.map(e => [e.id, e]))
    const crit = new Map(s.criteria.map(c => [c.id, c.label]))
    const surv = new Map(s.surveys.map(x => [x.id, x.title]))
    const critById = new Map(s.criteria.map(c => [c.id, c]))
    const vote = new Map(s.votes.map(v => [v.id, v]))
    // quarterly: one row per score (1 star = 1 point); annual: one row per choice (1 vote = 1 point)
    downloadCsv(t('all-scores.csv', 'toutes-les-notes.csv'), [
      [t('Survey', 'Sondage'), 'Date', t('Voter', 'Votant'), t('Chosen', 'Choisi'), t('Criterion or category', 'Critère ou catégorie'), 'Points'],
      ...s.scores.flatMap(sc => {
        const v = vote.get(sc.vote_id)
        if (!v?.target_employee_id) return []
        return [[surv.get(v.survey_id) ?? '', v.created_at, emp.get(v.voter_employee_id)?.name ?? '', emp.get(v.target_employee_id)?.name ?? '', crit.get(sc.criterion_id) ?? '', sc.stars]]
      }),
      ...s.votes.flatMap(v => Object.entries(v.picks ?? {}).flatMap(([cid, value]) => {
        const c = critById.get(cid)
        if (!c) return []
        return [[surv.get(v.survey_id) ?? '', v.created_at, emp.get(v.voter_employee_id)?.name ?? '', pickLabel(s, c, value), c.label, 1]]
      })),
    ])
  }, t('Export downloaded', 'Export téléchargé'))
}
async function exportStaffList() {
  await attempt(async () => {
    const s = await loadSnapshot()
    downloadCsv(t('staff-list.csv', 'liste-du-personnel.csv'), [
      [t('Name', 'Nom'), 'Email', t('Department', 'Département'), t('Can vote', 'Peut voter')],
      ...s.employees.map(e => [e.name, e.email, e.department ?? '', e.active ? t('yes', 'oui') : t('no', 'non')]),
    ])
  }, t('Export downloaded', 'Export téléchargé'))
}

const STACK = computed(() => [
  [t('Interface', 'Interface'), 'Vue 3 · TypeScript · Vite · Tailwind CSS v4 · Motion'],
  [t('Data', 'Données'), 'Cloud Firestore'],
  [t('Sign-in', 'Connexion'), t('Firebase Authentication (email + password, verified email)', 'Firebase Authentication (email + mot de passe, email vérifié)')],
  [t('Hosting', 'Hébergement'), t('Vercel, single-page app', 'Vercel, application monopage')],
])
const COLLECTIONS = computed(() => [
  ['employees', t('Staff list: name, email, department, can vote.', 'Personnel : nom, email, département, peut voter.')],
  ['surveys · criteria', t('Surveys, their dates and their criteria (or award categories).', 'Sondages, leurs dates et leurs critères (ou catégories de prix).')],
  ['nominees', t('Who HR nominated in each category of an annual survey.', 'Les nommés du RH dans chaque catégorie d’un sondage annuel.')],
  ['photos', t('Nominee photos (small JPEG), read one by one by voters, never listed.', 'Photos des nommés (petit JPEG), lues une par une par les votants, jamais listées.')],
  ['survey_exclusions', t('People who cannot be voted for in a survey.', 'Personnes qui ne peuvent pas être votées dans un sondage.')],
  ['votes', t('One document per voter and survey, with the scores or the annual choices. Staff only.', 'Un document par votant et par sondage, avec les notes ou les choix annuels. Réservé au personnel.')],
  ['ballots', t('Public “has voted” marker, without content: blocks a second vote.', 'Marqueur public « a voté », sans contenu : bloque un second vote.')],
  ['voters · directory', t('Public mirrors for voting without an account (no email listing).', 'Miroirs publics pour voter sans compte (aucune liste d’emails).')],
  ['staff', t('HR and IT admin access, by verified email.', 'Accès RH et Admin IT, par email vérifié.')],
  ['audit_log', t('Every change, with who and when.', 'Chaque modification, avec qui et quand.')],
])
const ENV = ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_APP_ID']

// ---------- getting started ----------
const STEPS = computed(() => [
  { icon: 'users', title: t('Import the staff', 'Importer le personnel'), to: '/admin/employes', cta: t('Employees', 'Employés'),
    text: t('Employees › Import a list: an Excel or CSV file with the Name, Email and Department columns. The template is on the same page.', 'Employés › Importer une liste : un fichier Excel ou CSV avec les colonnes Nom, Email et Département. Le modèle est sur la même page.') },
  { icon: 'clipboard', title: t('Create the survey', 'Créer le sondage'), to: '/admin/sondages/nouveau', cta: t('New survey', 'Nouveau sondage'),
    text: t('Name, opening and closing dates and times, criteria scored 1 to 5, people who can be voted for, then the summary.', 'Nom, dates et heures d’ouverture et de clôture, critères notés de 1 à 5, personnes votables, puis le récapitulatif.') },
  { icon: 'link', title: t('Share the link', 'Partager le lien'), to: '/admin', cta: t('Home', 'Accueil'),
    text: t('Copy the voting link from Home and send it to the staff. Each person types their work email: an email votes only once.', 'Copiez le lien de vote depuis l’accueil et envoyez-le au personnel. Chacun saisit son email professionnel : un email ne vote qu’une fois.') },
  { icon: 'mail', title: t('Follow and remind', 'Suivre et relancer'), to: '/admin', cta: t('Home', 'Accueil'),
    text: t('Home shows the votes received, the turnout and the people to remind; copy their emails in one click.', 'L’accueil montre les votes reçus, la participation et les personnes à relancer ; copiez leurs emails en un clic.') },
  { icon: 'trophy', title: t('End the vote, read the ranking', 'Terminer le vote, lire le classement'), to: '/admin/classement', cta: t('Ranking', 'Classement'),
    text: t('The survey closes by itself at the planned time, or with “End the vote”. Points add up; on a tie, the number of voters decides.', 'Le sondage se ferme seul à l’heure prévue, ou avec « Terminer le vote ». Les points s’additionnent ; en cas d’égalité, le nombre de votants départage.') },
])
const KEYS = computed(() => [
  [['Ctrl', 'K'], t('Search anything', 'Tout rechercher')],
  [['/'], t('Search, from anywhere', 'Rechercher, depuis n’importe où')],
  [['['], t('Collapse or expand the menu', 'Réduire ou développer le menu')],
  [['Esc'], t('Close a menu or a dialog', 'Fermer un menu ou une fenêtre')],
])
</script>

<template>
  <div v-if="current">
    <!-- phones: the sections as a scrolling row (the panel lives in the sidebar on desktop) -->
    <nav class="-mx-4 mb-5 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:hidden" :aria-label="t('Settings sections', 'Sections des paramètres')">
      <div class="flex w-max gap-1.5">
        <RouterLink v-for="s in sections" :key="s.id" :to="`/admin/parametres/${s.id}`"
                    class="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-body font-semibold ring-1 ring-inset transition-colors"
                    :class="s.id === section ? 'bg-brand text-white ring-brand' : 'bg-white text-ink ring-line hover:ring-brand/40'">
          <Icon :name="s.icon" :size="15" />{{ s.label }}
        </RouterLink>
      </div>
    </nav>

    <PageHeader :title="current.label" :icon="current.icon" :description="DESCRIPTION[section]" />

    <!-- ===== profile ===== -->
    <template v-if="section === 'profil'">
      <section class="panel mt-5">
        <div class="panel-head"><h2 class="h-sec">{{ t('Your name', 'Votre nom') }}</h2></div>
        <form class="grid gap-4 p-4 sm:grid-cols-2" @submit.prevent="saveProfile">
          <label class="lbl">{{ t('First name', 'Prénom') }}
            <input v-model="first" class="field mt-1.5 font-normal" autocomplete="given-name" :placeholder="t('e.g. Amina', 'ex. Amina')" />
          </label>
          <label class="lbl">{{ t('Last name', 'Nom') }}
            <input v-model="last" class="field mt-1.5 font-normal" autocomplete="family-name" :placeholder="t('e.g. Ngono', 'ex. Ngono')" />
          </label>
          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 sm:col-span-2">
            <p class="hint">{{ t('Shown in the sidebar instead of your email.', 'Affiché dans la barre latérale à la place de votre email.') }}</p>
            <button class="btn-primary" :disabled="!dirty || saving">{{ saving ? t('Saving…', 'Enregistrement…') : t('Save', 'Enregistrer') }}</button>
          </div>
        </form>
      </section>

      <section class="panel mt-4">
        <div class="panel-head"><h2 class="h-sec">{{ t('Account', 'Compte') }}</h2></div>
        <dl class="divide-y divide-line">
          <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <dt class="text-muted">Email</dt><dd class="font-semibold">{{ session.email }}</dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <dt class="text-muted">{{ t('Role', 'Rôle') }}</dt>
            <dd><span class="pill bg-brand-soft text-brand">{{ roleLabel(session.role) }}</span></dd>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <dt class="text-muted">{{ t('Password', 'Mot de passe') }}</dt>
            <dd><button type="button" class="btn-quiet h-8" @click="passwordLink"><Icon name="mail" :size="15" />{{ t('Email me a link to change it', 'Recevoir un lien pour le changer') }}</button></dd>
          </div>
        </dl>
      </section>
    </template>

    <!-- ===== language ===== -->
    <template v-else-if="section === 'langue'">
      <fieldset class="mt-5 grid gap-3 sm:grid-cols-2">
        <legend class="sr-only">{{ t('Language', 'Langue') }}</legend>
        <label v-for="l in LANGS" :key="l.value" :lang="l.value"
               class="relative flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-4 transition-colors duration-150"
               :class="lang === l.value ? 'border-brand' : 'border-line hover:border-brand/40'">
          <input type="radio" name="lang" class="sr-only" :value="l.value" :checked="lang === l.value" @change="setLang(l.value)" />
          <span class="grid size-9 shrink-0 place-items-center rounded-md text-sec font-bold transition-colors duration-150"
                :class="lang === l.value ? 'bg-momo text-brand-deep' : 'bg-brand-soft text-brand'">{{ l.value.toUpperCase() }}</span>
          <span class="min-w-0 flex-1">
            <span class="block text-sec font-semibold">{{ l.name }}</span>
            <span class="mt-0.5 block text-meta text-muted">{{ l.sample }}</span>
          </span>
          <motion.span v-if="lang === l.value" layout-id="lang-check" class="grid size-5 shrink-0 place-items-center rounded-full bg-brand text-white"
                       :transition="{ type: 'spring', stiffness: 500, damping: 38 }">
            <Icon name="check" :size="12" />
          </motion.span>
        </label>
      </fieldset>
      <p class="mt-4 flex gap-2 text-body text-muted">
        <Icon name="info" :size="16" class="mt-0.5 shrink-0 text-brand" />
        {{ t('The choice is kept on this device. Sign-in emails (confirmation, password) follow it too. The voting page has its own EN / FR switch.', 'Le choix est gardé sur cet appareil. Les emails de connexion (confirmation, mot de passe) le suivent aussi. La page de vote a son propre bouton EN / FR.') }}
      </p>
    </template>

    <!-- ===== getting started ===== -->
    <template v-else-if="section === 'guide'">
      <ol class="panel mt-5 divide-y divide-line">
        <li v-for="(s, i) in STEPS" :key="s.title" class="flex gap-3.5 px-4 py-4">
          <SignTile :icon="s.icon" tone="soft" size="md" />
          <div class="min-w-0 flex-1">
            <h2 class="h-sec"><span class="num text-muted">{{ i + 1 }}.</span> {{ s.title }}</h2>
            <p class="mt-1 max-w-[62ch] text-body text-muted">{{ s.text }}</p>
          </div>
          <RouterLink :to="s.to" class="btn-ghost hidden h-8 self-center sm:inline-flex">{{ s.cta }}<Icon name="arrowRight" :size="14" /></RouterLink>
        </li>
      </ol>
      <section class="panel mt-4">
        <div class="panel-head"><h2 class="h-sec">{{ t('Keyboard shortcuts', 'Raccourcis clavier') }}</h2></div>
        <dl class="divide-y divide-line">
          <div v-for="k in KEYS" :key="k[1] as string" class="flex items-center justify-between gap-3 px-4 py-2.5">
            <dt class="text-ink">{{ k[1] }}</dt>
            <dd class="flex gap-1"><span v-for="c in k[0]" :key="c" class="kbd">{{ c }}</span></dd>
          </div>
        </dl>
      </section>
    </template>

    <!-- ===== technical documentation (IT) ===== -->
    <template v-else-if="section === 'documentation'">
      <section class="mt-5">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 class="h-sec">{{ t('Live connection', 'Connexion en direct') }}</h2>
          <span class="pill" :class="api.demo ? 'bg-momo-soft text-ink' : 'bg-ok-soft text-ok'"><span class="size-1.5 rounded-full" :class="api.demo ? 'bg-momo-deep' : 'bg-ok'" />{{ backend }}</span>
        </div>
        <StateError v-if="countsError" :message="countsError" @retry="loadCounts" />
        <StatStrip v-else :items="counts.length ? counts : [{ label: t('Employees', 'Employés'), value: '' }, { label: t('Surveys', 'Sondages'), value: '' }, { label: t('Criteria', 'Critères'), value: '' }, { label: 'Votes', value: '' }, { label: t('Scores', 'Notes'), value: '' }]" :loading="countsLoading" />
      </section>

      <section class="panel mt-4">
        <div class="panel-head">
          <h2 class="h-sec">{{ t('Backup', 'Sauvegarde') }}</h2>
          <button type="button" class="btn-quiet h-8" @click="exportScores"><Icon name="download" :size="15" />{{ t('Export every score (CSV)', 'Exporter toutes les notes (CSV)') }}</button>
        </div>
        <p class="px-4 py-3 text-body text-muted">{{ t('One row per rated criterion, or per award choice in an annual survey: survey, date, voter, who or what was chosen, criterion or category, points.', 'Une ligne par critère noté, ou par choix de prix dans un sondage annuel : sondage, date, votant, personne ou département choisi, critère ou catégorie, points.') }}</p>
      </section>

      <section class="panel mt-4">
        <div class="panel-head"><h2 class="h-sec">{{ t('Architecture', 'Architecture') }}</h2></div>
        <dl class="divide-y divide-line">
          <div v-for="r in STACK" :key="r[0]" class="grid gap-1 px-4 py-2.5 sm:grid-cols-[150px_1fr]">
            <dt class="text-muted">{{ r[0] }}</dt><dd class="font-semibold">{{ r[1] }}</dd>
          </div>
        </dl>
      </section>

      <section class="panel mt-4">
        <div class="panel-head"><h2 class="h-sec">{{ t('Data (Firestore collections)', 'Données (collections Firestore)') }}</h2></div>
        <dl class="divide-y divide-line">
          <div v-for="c in COLLECTIONS" :key="c[0]" class="grid gap-1 px-4 py-2.5 sm:grid-cols-[170px_1fr]">
            <dt><code class="fig text-meta font-semibold text-brand-deep">{{ c[0] }}</code></dt><dd class="text-ink">{{ c[1] }}</dd>
          </div>
        </dl>
      </section>

      <div class="mt-4 grid gap-4 md:grid-cols-2">
        <section class="panel">
          <div class="panel-head"><h2 class="h-sec">{{ t('Security', 'Sécurité') }}</h2><Icon name="shield" :size="16" class="text-muted" /></div>
          <ul class="space-y-2 px-4 py-3 text-body">
            <li>{{ t('The rules live in', 'Les règles sont dans') }} <code class="fig text-meta font-semibold text-brand-deep">firebase/firestore.rules</code>.</li>
            <li>{{ t('Publish them again in Firebase › Firestore › Rules after every change.', 'Republiez-les dans Firebase › Firestore › Règles après chaque modification.') }}</li>
            <li class="text-muted">{{ t('Staff are recognised by their verified email in “staff”; a vote is only accepted with its ballot marker.', 'Le personnel est reconnu par son email vérifié dans « staff » ; un vote n’est accepté qu’avec son marqueur de bulletin.') }}</li>
          </ul>
        </section>
        <section class="panel">
          <div class="panel-head"><h2 class="h-sec">{{ t('Deployment', 'Déploiement') }}</h2><Icon name="cloud" :size="16" class="text-muted" /></div>
          <div class="px-4 py-3 text-body">
            <p>{{ t('Vercel environment variables:', 'Variables d’environnement Vercel :') }}</p>
            <ul class="mt-2 space-y-1">
              <li v-for="v in ENV" :key="v"><code class="fig text-meta font-semibold text-brand-deep">{{ v }}</code></li>
            </ul>
            <p class="mt-2 text-muted">{{ t('Without them the app starts in demo mode.', 'Sans elles, l’application démarre en mode démo.') }}</p>
          </div>
        </section>
      </div>
    </template>

    <!-- ===== support documents (IT) ===== -->
    <template v-else-if="section === 'support'">
      <section class="panel mt-5">
        <div class="panel-head"><h2 class="h-sec">{{ t('Templates', 'Modèles') }}</h2></div>
        <ul class="divide-y divide-line">
          <li class="flex flex-wrap items-center gap-3 px-4 py-3">
            <SignTile icon="fileText" tone="soft" />
            <span class="min-w-0 flex-1">
              <span class="block font-semibold">{{ t('Staff import template', 'Modèle d’import du personnel') }}</span>
              <span class="hint">{{ t('Name, Email, Department columns', 'Colonnes Nom, Email, Département') }}</span>
            </span>
            <a href="/modele-employes.xlsx" download class="btn-quiet h-8"><Icon name="download" :size="15" />Excel</a>
            <a href="/modele-employes.csv" download class="btn-quiet h-8"><Icon name="download" :size="15" />CSV</a>
          </li>
        </ul>
      </section>

      <section class="panel mt-4">
        <div class="panel-head"><h2 class="h-sec">{{ t('Exports', 'Exports') }}</h2></div>
        <ul class="divide-y divide-line">
          <li class="flex flex-wrap items-center gap-3 px-4 py-3">
            <SignTile icon="users" tone="soft" />
            <span class="min-w-0 flex-1"><span class="block font-semibold">{{ t('Staff list', 'Liste du personnel') }}</span><span class="hint">CSV</span></span>
            <button type="button" class="btn-quiet h-8" @click="exportStaffList"><Icon name="download" :size="15" />{{ t('Download', 'Télécharger') }}</button>
          </li>
          <li class="flex flex-wrap items-center gap-3 px-4 py-3">
            <SignTile icon="database" tone="soft" />
            <span class="min-w-0 flex-1"><span class="block font-semibold">{{ t('Every score', 'Toutes les notes') }}</span><span class="hint">CSV</span></span>
            <button type="button" class="btn-quiet h-8" @click="exportScores"><Icon name="download" :size="15" />{{ t('Download', 'Télécharger') }}</button>
          </li>
        </ul>
      </section>

      <section class="panel mt-4">
        <div class="panel-head"><h2 class="h-sec">{{ t('Useful links', 'Liens utiles') }}</h2></div>
        <ul class="divide-y divide-line">
          <li>
            <RouterLink to="/admin/parametres/guide" class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-subtle">
              <SignTile icon="book" tone="soft" /><span class="flex-1 font-semibold">{{ t('Getting started guide', 'Guide de prise en main') }}</span><Icon name="chevron" :size="16" class="text-muted" />
            </RouterLink>
          </li>
          <li>
            <a href="/" target="_blank" rel="noopener" class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-subtle">
              <SignTile icon="eye" tone="soft" /><span class="flex-1 font-semibold">{{ t('Voting page', 'Page de vote') }}</span><Icon name="external" :size="15" class="text-muted" />
            </a>
          </li>
          <li v-if="!api.demo">
            <a :href="`https://console.firebase.google.com/project/${firebaseProject}`" target="_blank" rel="noopener" class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-subtle">
              <SignTile icon="database" tone="soft" /><span class="flex-1 font-semibold">{{ t('Firebase console', 'Console Firebase') }}</span><Icon name="external" :size="15" class="text-muted" />
            </a>
          </li>
          <li>
            <a href="https://vercel.com/dashboard" target="_blank" rel="noopener" class="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-subtle">
              <SignTile icon="cloud" tone="soft" /><span class="flex-1 font-semibold">{{ t('Vercel dashboard', 'Tableau de bord Vercel') }}</span><Icon name="external" :size="15" class="text-muted" />
            </a>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
