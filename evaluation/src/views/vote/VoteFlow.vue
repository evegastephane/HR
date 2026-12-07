<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { api } from '../../lib/api'
import type { PublicSurvey } from '../../lib/types'
import Icon from '../../components/Icon.vue'
import StageHeader from '../../components/StageHeader.vue'
import ScorePicker from '../../components/ScorePicker.vue'
import { fmtDate } from '../../lib/status'
import LangToggle from '../../components/LangToggle.vue'
import AnnualVote from './AnnualVote.vue'
import { t } from '../../lib/i18n'

const props = defineProps<{ id?: string }>()

type Step = 'email' | 'who' | 'rate' | 'recap' | 'done'
const survey = ref<PublicSurvey | null>(null)
const loading = ref(true)
const loadError = ref('')

const step = ref<Step>('email')
const critIndex = ref(0)
const dir = ref<'fwd' | 'back'>('fwd')

const email = ref('')
const voterName = ref('')
const emailError = ref('')
const checking = ref(false)

const query = ref('')
const results = ref<{ id: string; name: string; department: string | null }[]>([])
const searching = ref(false)
const target = ref<{ id: string; name: string; department: string | null } | null>(null)

const stars = ref<Record<string, number>>({})
const submitting = ref(false)
const submitError = ref('')
const editingFromRecap = ref(false)

const criteria = computed(() => survey.value?.criteria ?? [])
const current = computed(() => criteria.value[critIndex.value])
const totalSteps = computed(() => criteria.value.length + 2) // who + criteria + recap
const position = computed(() => {
  if (step.value === 'who') return 1
  if (step.value === 'rate') return critIndex.value + 2
  if (step.value === 'recap') return totalSteps.value
  return 0
})
const firstName = computed(() => voterName.value.split(' ')[0])
const missingScore = computed(() => criteria.value.some(c => !stars.value[c.id]))
// desktop: hero screens centre vertically; the search step stays top-aligned so the field never moves while typing
const hero = computed(() => loading.value || !!loadError.value || step.value === 'email')
const centered = computed(() => hero.value || step.value !== 'who')

onMounted(async () => {
  try {
    const id = props.id ?? (await api.activeSurvey())
    if (!id) { loadError.value = 'none'; return }
    survey.value = await api.surveyPublic(id)
    if (!survey.value) loadError.value = 'missing'
    else if (survey.value.not_started) loadError.value = 'notyet'
    else if (!survey.value.active) loadError.value = 'closed'
    else if (!survey.value.criteria.length) loadError.value = 'empty'
  } catch {
    loadError.value = 'network'
  } finally {
    loading.value = false
  }
})

function go(next: Step, back = false) {
  dir.value = back ? 'back' : 'fwd'
  step.value = next
}
function focusStep() {
  ;(document.querySelector('[data-autofocus]') as HTMLElement | null)?.focus()
}

async function submitEmail() {
  emailError.value = ''
  const value = email.value.trim()
  if (!/^\S+@\S+\.\S+$/.test(value)) { emailError.value = t('Enter a valid email address, e.g. firstname.lastname@company.com.', 'Saisissez une adresse email valide, par ex. prenom.nom@entreprise.com.'); return }
  checking.value = true
  try {
    const res = await api.checkVoter(survey.value!.id, value)
    if (res.ok) {
      voterName.value = res.name
      go('who')
    } else if (res.reason === 'unknown') {
      emailError.value = t('This email is not on the employee list. Check the spelling or contact HR.', 'Cet email ne figure pas dans la liste des employés. Vérifiez l’orthographe ou contactez les RH.')
    } else if (res.reason === 'already') {
      voterName.value = res.name ?? ''
      emailError.value = 'already'
    } else if (res.reason === 'notyet') {
      emailError.value = t('Voting is not open yet.', 'Le vote n’est pas encore ouvert.')
    } else {
      emailError.value = t('This survey is closed.', 'Ce sondage est clôturé.')
    }
  } catch {
    emailError.value = t('Could not connect. Check your network and try again.', 'Connexion impossible. Vérifiez votre réseau et réessayez.')
  } finally {
    checking.value = false
  }
}

let timer: number | undefined
async function search() {
  if (query.value.trim().length < 2) { results.value = []; return }
  searching.value = true
  try {
    results.value = await api.searchEmployees(survey.value!.id, email.value, query.value)
  } finally {
    searching.value = false
  }
}
watch(query, () => { clearTimeout(timer); timer = window.setTimeout(search, 180) })

function choose(p: { id: string; name: string; department: string | null }) {
  if (target.value?.id !== p.id) stars.value = {}
  target.value = p
  query.value = ''
}

function startRating() {
  critIndex.value = 0
  go('rate')
}

function nextCriterion() {
  if (editingFromRecap.value) { editingFromRecap.value = false; return go('recap') }
  if (critIndex.value < criteria.value.length - 1) { dir.value = 'fwd'; critIndex.value++ }
  else go('recap')
}
function prevCriterion() {
  if (critIndex.value > 0) { dir.value = 'back'; critIndex.value-- }
  else go('who', true)
}
function editCriterion(i: number) {
  editingFromRecap.value = true
  critIndex.value = i
  go('rate', true)
}

async function submit() {
  submitting.value = true
  submitError.value = ''
  try {
    const res = await api.submitVote(survey.value!.id, email.value, target.value!.id,
      criteria.value.map(c => ({ criterion_id: c.id, stars: stars.value[c.id] })))
    if (res.ok) go('done')
    else if (res.reason === 'already') submitError.value = t('A vote has already been recorded with this email for this survey.', 'Un vote a déjà été enregistré avec cet email pour ce sondage.')
    else if (res.reason === 'scores') submitError.value = t('The criteria changed in the meantime. Reload the page to start again.', 'Les critères ont changé entre-temps. Rechargez la page pour recommencer.')
    else submitError.value = t('Your vote could not be saved. Try again.', 'Le vote n’a pas pu être enregistré. Réessayez.')
  } catch {
    submitError.value = t('Could not connect. Your vote has not been sent yet: try again.', 'Connexion impossible. Votre vote n’est pas encore envoyé : réessayez.')
  } finally {
    submitting.value = false
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key !== 'Enter' || step.value !== 'rate' || !current.value) return
  if (stars.value[current.value.id]) nextCriterion()
}

const initials = (n: string) => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()
</script>

<template>
  <!-- neutral while we learn which survey this is: quarterly and annual surveys each have their own stage -->
  <div v-if="loading" class="grid min-h-dvh place-items-center bg-void" aria-busy="true">
    <span class="flex items-center gap-3 text-white/70">
      <span class="size-5 animate-spin rounded-full border-2 border-white/25 border-t-momo" />
      {{ t('Loading the survey…', 'Chargement du sondage…') }}
    </span>
  </div>
  <AnnualVote v-else-if="survey?.kind === 'annual'" :survey="survey" :error="loadError" />
  <main v-else class="stage" @keydown="onKey">
    <div class="stage-inner relative flex flex-col">
      <LangToggle tone="dark" class="absolute right-3 top-3 z-20 sm:right-5 sm:top-5" />
      <StageHeader />

      <!-- progress -->
      <div v-if="position" class="relative z-10 mx-auto w-full max-w-xl px-5 sm:px-8">
        <div class="flex items-center gap-3">
          <div class="flex flex-1 gap-1" aria-hidden="true">
            <span v-for="n in totalSteps" :key="n" class="h-1.5 flex-1 rounded-full transition-colors duration-500"
                  :class="n <= position ? 'bg-momo' : 'bg-white/20'" />
          </div>
          <span class="num text-sm font-semibold text-mist" aria-live="polite">{{ position }}/{{ totalSteps }}</span>
        </div>
      </div>

      <section class="relative z-10 mx-auto flex w-full flex-1 flex-col px-5 pb-8 pt-6 sm:px-8 sm:pt-10 lg:pb-16"
               :class="[hero ? 'max-w-xl lg:max-w-4xl' : 'max-w-xl', centered && 'lg:justify-center']">
        <!-- unavailable -->
        <div v-if="loadError" class="my-auto text-center">
          <h1 class="yellow-title text-[2.6rem] leading-[0.92] sm:text-7xl lg:text-8xl lg:leading-[0.88]">Fintech<br />HR Day</h1>
          <p class="tagline tagline-ruled mt-4 justify-center text-lg sm:text-2xl">“It’s All About You”</p>
          <p class="mx-auto mt-8 max-w-sm text-lg leading-relaxed text-mist">
            <template v-if="loadError === 'notyet'">{{ t('Voting opens on {d}. Come back then.', 'Le vote ouvrira le {d}. Revenez à ce moment-là.', { d: fmtDate(survey?.starts_at) }) }}</template>
            <template v-else-if="loadError === 'closed'">{{ t('This survey is closed. Thank you to everyone who voted.', 'Ce sondage est clôturé. Merci à toutes celles et ceux qui ont voté.') }}</template>
            <template v-else-if="loadError === 'network'">{{ t('Cannot reach the server. Check your connection, then reload the page.', 'Impossible de joindre le serveur. Vérifiez votre connexion puis rechargez la page.') }}</template>
            <template v-else-if="loadError === 'empty'">{{ t('This survey has no criteria yet. Come back a little later.', 'Ce sondage n’a pas encore de critères. Revenez un peu plus tard.') }}</template>
            <template v-else>{{ t('No survey is open right now. Use the link sent by HR.', 'Aucun sondage n’est ouvert pour le moment. Utilisez le lien envoyé par les RH.') }}</template>
          </p>
        </div>

        <Transition v-else :name="dir === 'fwd' ? 'slide-fwd' : 'slide-back'" mode="out-in" @after-enter="focusStep">
          <!-- 1. email -->
          <form v-if="step === 'email'" key="email" class="flex flex-1 flex-col lg:flex-none lg:items-center lg:text-center"
                @submit.prevent="submitEmail" novalidate>
            <h1 class="yellow-title text-[2.6rem] leading-[0.92] sm:text-7xl lg:text-8xl lg:leading-[0.88]">Fintech<br />HR Day</h1>
            <p class="tagline mt-3 text-xl sm:text-2xl lg:mt-5 lg:text-[1.75rem] lg:tagline-ruled">“It’s All About You”</p>
            <p class="mt-6 max-w-md text-[1.05rem] leading-relaxed text-mist lg:mt-8 lg:text-lg">
              {{ t('Put a colleague in the spotlight. Rate them on {n} criteria in under a minute.', 'Mettez en lumière un collègue. Notez-le sur {n} critères, en moins d’une minute.', { n: criteria.length }) }}
            </p>
            <p v-if="survey?.ends_at" class="mt-3 flex items-center gap-2 text-sm text-mist">
              <Icon name="clock" :size="16" class="text-momo" />
              <span>{{ t('Voting open until', 'Vote ouvert jusqu’au') }} <strong class="font-semibold text-white">{{ fmtDate(survey.ends_at) }}</strong></span>
            </p>

            <div class="mt-8 w-full lg:mt-10 lg:max-w-xl lg:text-left">
              <label for="email" class="block text-sm font-semibold">{{ t('Your work email', 'Votre email professionnel') }}</label>
              <div class="mt-2 lg:flex lg:gap-3">
                <input id="email" v-model="email" data-autofocus type="email" inputmode="email" autocomplete="email"
                       :placeholder="t('firstname.lastname@company.com', 'prenom.nom@entreprise.com')" class="field-dark lg:flex-1"
                       :aria-invalid="!!emailError" aria-describedby="email-msg" />
                <!-- desktop: the action sits right next to the field -->
                <button class="btn-momo hidden shrink-0 lg:inline-flex" :disabled="checking || !email.trim()">
                  <span v-if="checking" class="size-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink" />
                  {{ checking ? t('Checking…', 'Vérification…') : t('Next', 'Suivant') }}
                  <Icon v-if="!checking" name="arrowRight" />
                </button>
              </div>
              <div id="email-msg" aria-live="polite">
                <p v-if="emailError === 'already'" class="mt-3 flex gap-2.5 rounded-xl bg-white/10 p-3.5 text-sm leading-relaxed">
                  <Icon name="check" class="mt-0.5 text-momo" />
                  <span>{{ voterName
                    ? t('{name}, you have already voted in this survey. Thank you for taking part!', '{name}, vous avez déjà voté pour ce sondage. Merci pour votre participation !', { name: voterName.split(' ')[0] })
                    : t('You have already voted in this survey. Thank you for taking part!', 'Vous avez déjà voté pour ce sondage. Merci pour votre participation !') }}</span>
                </p>
                <p v-else-if="emailError" class="mt-3 flex gap-2.5 text-sm leading-relaxed text-[#ffb3d1]">
                  <Icon name="alert" class="mt-0.5" :size="18" />{{ emailError }}
                </p>
              </div>
            </div>

            <!-- phone: the action waits under the thumb -->
            <div class="mt-auto pt-8 lg:hidden">
              <button class="btn-momo w-full sm:w-auto sm:min-w-48" :disabled="checking || !email.trim()">
                <span v-if="checking" class="size-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink" />
                {{ checking ? t('Checking…', 'Vérification…') : t('Next', 'Suivant') }}
                <Icon v-if="!checking" name="arrowRight" />
              </button>
            </div>
          </form>

          <!-- 2. who -->
          <div v-else-if="step === 'who'" key="who" class="flex flex-1 flex-col lg:flex-none">
            <p class="text-mist">{{ t('Hello {name},', 'Bonjour {name},', { name: firstName }) }}</p>
            <h1 class="yellow-title mt-1 text-3xl leading-tight sm:text-5xl">{{ t('Who would you like to vote for?', 'Pour qui souhaitez-vous voter ?') }}</h1>
            <p class="mt-2 text-sm text-mist">{{ t('Type their name, then select them from the list.', 'Saisissez son nom, puis sélectionnez-le dans la liste.') }}</p>

            <div class="relative mt-6">
              <Icon name="search" class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mist" />
              <input v-model="query" data-autofocus type="search" :placeholder="t('Type a name…', 'Tapez un nom…')" :aria-label="t('Search for a colleague', 'Rechercher un collègue')"
                     autocomplete="off" class="field-dark pl-12" />
            </div>

            <!-- chosen colleague -->
            <div v-if="target && !query.trim()" class="mt-4 flex items-center gap-3.5 rounded-2xl bg-momo px-3 py-3 text-ink">
              <span class="grid size-11 shrink-0 place-items-center rounded-full bg-night text-sm font-bold text-momo">{{ initials(target.name) }}</span>
              <span class="min-w-0 flex-1">
                <span class="block truncate font-bold">{{ target.name }}</span>
                <span v-if="target.department" class="block truncate text-sm text-ink/70">{{ target.department }}</span>
              </span>
              <button type="button" class="rounded-lg p-2 hover:bg-ink/10" :aria-label="t('Change colleague', 'Changer de collègue')" @click="target = null"><Icon name="x" :size="18" /></button>
            </div>

            <!-- names appear only while typing -->
            <ul v-if="query.trim().length >= 2" class="mt-3 -mx-1 px-1 py-1" role="listbox" :aria-label="t('Colleagues', 'Collègues')">
              <li v-for="p in results" :key="p.id">
                <button type="button" role="option" :aria-selected="target?.id === p.id" @click="choose(p)"
                        class="flex w-full items-center gap-3.5 rounded-2xl px-3 py-2.5 text-left transition duration-200 hover:bg-white/10">
                  <span class="grid size-11 shrink-0 place-items-center rounded-full bg-white/12 text-sm font-bold text-white">{{ initials(p.name) }}</span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate font-bold">{{ p.name }}</span>
                    <span v-if="p.department" class="block truncate text-sm text-mist">{{ p.department }}</span>
                  </span>
                </button>
              </li>
              <li v-if="!results.length && !searching" class="px-3 py-6 text-center text-mist">
                {{ t('No eligible colleague matches “{q}”.', 'Aucun collègue éligible ne correspond à « {q} ».', { q: query.trim() }) }}
              </li>
            </ul>
            <p v-else-if="!target && query.trim().length === 1" class="mt-4 text-sm text-mist">{{ t('One more letter…', 'Encore une lettre…') }}</p>

            <div class="mt-auto flex items-center justify-between gap-3 pt-6 lg:mt-10">
              <button type="button" class="btn-ghost-light" @click="go('email', true)"><Icon name="arrowLeft" />{{ t('Back', 'Retour') }}</button>
              <button type="button" class="btn-momo" :disabled="!target" @click="startRating">{{ t('Next', 'Suivant') }}<Icon name="arrowRight" /></button>
            </div>
          </div>

          <!-- 3. one criterion per screen -->
          <div v-else-if="step === 'rate' && current" :key="'rate-' + current.id" class="flex flex-1 flex-col lg:flex-none">
            <p class="inline-flex items-center gap-2 self-start rounded-full bg-white/10 py-1 pl-1 pr-3.5 text-sm">
              <span class="grid size-7 place-items-center rounded-full bg-momo text-xs font-bold text-ink">{{ initials(target!.name) }}</span>
              {{ target!.name }}
            </p>
            <h1 class="yellow-title mt-6 text-[2.5rem] leading-[0.95] sm:text-6xl">{{ current.label }}</h1>
            <p v-if="current.description" class="mt-3 max-w-md text-lg leading-relaxed text-mist">{{ current.description }}</p>

            <div class="my-auto py-10">
              <ScorePicker v-model="stars[current.id]" data-autofocus :label="current.label" />
            </div>

            <div class="flex items-center justify-between gap-3">
              <button type="button" class="btn-ghost-light" @click="editingFromRecap ? go('recap', true) : prevCriterion()">
                <Icon name="arrowLeft" />{{ t('Back', 'Retour') }}
              </button>
              <button type="button" class="btn-momo" :disabled="!stars[current.id]" @click="nextCriterion">
                {{ editingFromRecap ? t('Confirm', 'Valider') : t('Next', 'Suivant') }}<Icon name="arrowRight" />
              </button>
            </div>
          </div>

          <!-- 4. recap -->
          <div v-else-if="step === 'recap'" key="recap" class="flex flex-1 flex-col lg:flex-none">
            <h1 class="yellow-title text-3xl leading-tight sm:text-5xl">{{ t('Summary', 'Récapitulatif') }}</h1>
            <p class="mt-2 text-mist">{{ t('Your rating of', 'Votre évaluation de') }} <strong class="text-white">{{ target!.name }}</strong></p>

            <ul class="mt-6 divide-y divide-white/10 rounded-2xl bg-[#00243f]/65">
              <li v-for="(c, i) in criteria" :key="c.id" class="flex items-center gap-3 px-4 py-3">
                <span class="min-w-0 flex-1 text-[0.95rem] font-semibold leading-snug">{{ c.label }}</span>
                <span class="num inline-flex h-9 min-w-14 shrink-0 items-baseline justify-center rounded-xl bg-momo px-2 pt-1.5 text-lg font-extrabold leading-none text-ink">{{ stars[c.id] ?? '—' }}<span class="text-xs font-bold text-ink/60">/5</span></span>
                <button type="button" class="rounded-lg p-2 text-mist transition hover:bg-white/10 hover:text-white"
                        :aria-label="t('Edit {c}', 'Modifier {c}', { c: c.label })" @click="editCriterion(i)"><Icon name="edit" :size="18" /></button>
              </li>
            </ul>

            <p class="mt-5 flex gap-2.5 text-sm leading-relaxed text-mist">
              <Icon name="alert" :size="18" class="mt-0.5 text-momo" />
              {{ t('Once sent, your vote is final: you will not be able to vote again in this survey.', 'Une fois envoyé, votre vote est définitif : vous ne pourrez plus voter pour ce sondage.') }}
            </p>
            <p v-if="missingScore" role="alert" class="mt-3 text-sm text-[#ffb3d1]">{{ t('Rate every criterion before sending (pencil to edit).', 'Notez chaque critère avant d’envoyer (crayon pour modifier).') }}</p>
            <p v-if="submitError" role="alert" class="mt-3 text-sm text-[#ffb3d1]">{{ submitError }}</p>

            <div class="mt-auto flex items-center justify-between gap-3 pt-8 lg:mt-10">
              <button type="button" class="btn-ghost-light" @click="critIndex = criteria.length - 1; go('rate', true)">
                <Icon name="arrowLeft" />{{ t('Back', 'Retour') }}
              </button>
              <button type="button" class="btn-momo" :disabled="submitting || missingScore" @click="submit">
                <span v-if="submitting" class="size-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink" />
                {{ submitting ? t('Sending…', 'Envoi…') : t('Submit', 'Soumettre') }}<Icon v-if="!submitting" name="check" />
              </button>
            </div>
          </div>

          <!-- 5. done -->
          <div v-else-if="step === 'done'" key="done" class="my-auto text-center">
            <div class="done-badge mx-auto grid size-24 place-items-center rounded-full bg-momo text-ink">
              <Icon name="check" :size="48" />
            </div>
            <h1 class="yellow-title mt-8 text-4xl leading-tight sm:text-6xl">{{ t('Thank you, {name}!', 'Merci {name} !', { name: firstName }) }}</h1>
            <p class="mx-auto mt-4 max-w-sm text-lg text-mist">
              {{ t('Your vote for', 'Votre vote pour') }} <strong class="text-white">{{ target!.name }}</strong> {{ t('has been recorded.', 'est enregistré.') }}
            </p>
            <p class="tagline tagline-ruled mt-10 justify-center text-xl">“It’s All About You”</p>
          </div>
        </Transition>
      </section>
    </div>
  </main>
</template>

<style scoped>
.slide-fwd-enter-active, .slide-fwd-leave-active,
.slide-back-enter-active, .slide-back-leave-active {
  transition: opacity 0.28s var(--ease-out-expo), transform 0.38s var(--ease-out-expo), filter 0.28s;
}
.slide-fwd-leave-active, .slide-back-leave-active { pointer-events: none; }
.slide-fwd-enter-from { opacity: 0; transform: translateX(36px); filter: blur(4px); }
.slide-fwd-leave-to { opacity: 0; transform: translateX(-24px); }
.slide-back-enter-from { opacity: 0; transform: translateX(-36px); filter: blur(4px); }
.slide-back-leave-to { opacity: 0; transform: translateX(24px); }

.done-badge { animation: pop 0.7s var(--ease-out-expo) both; box-shadow: 0 16px 40px -10px rgb(255 204 0 / 0.5); }
@keyframes pop { from { transform: scale(0.4); opacity: 0; } to { transform: scale(1); opacity: 1; } }
</style>
