<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { api } from '../../lib/api'
import { optionsFor } from '../../lib/annual'
import { photoOf, usePhotos } from '../../lib/photo'
import { fmtDate } from '../../lib/status'
import { t } from '../../lib/i18n'
import type { PublicCriterion, PublicOption, PublicSurvey } from '../../lib/types'
import Icon from '../../components/Icon.vue'
import LangToggle from '../../components/LangToggle.vue'

// The annual vote: the MMC End of Year Rewards 2026 poster (an eclipse on night blue) is the stage.
// One screen per category, one choice per screen, then a summary.
const props = defineProps<{ survey: PublicSurvey; error?: string }>()

type Step = 'email' | 'pick' | 'recap' | 'done'
const step = ref<Step>('email')
const dir = ref<'fwd' | 'back'>('fwd')
const idx = ref(0)

const email = ref('')
const emailError = ref('')
const already = ref(false)
const checking = ref(false)
const voter = ref<{ id: string; name: string; department: string | null } | null>(null)

const picks = ref<Record<string, string>>({})
const filter = ref('')
const submitting = ref(false)
const submitError = ref('')
const fromRecap = ref(false)

// categories that offer this voter a choice (never themselves, never their own department)
const steps = computed(() => (voter.value ? props.survey.criteria.filter(c => optionsFor(c, voter.value!).length) : []))
const current = computed<PublicCriterion | undefined>(() => steps.value[idx.value])
const options = computed(() => (current.value && voter.value ? optionsFor(current.value, voter.value) : []))
const shown = computed(() => {
  const n = filter.value.trim().toLowerCase()
  return n ? options.value.filter(o => `${o.label} ${o.sub ?? ''}`.toLowerCase().includes(n)) : options.value
})
const total = computed(() => steps.value.length + 1)
const position = computed(() => (step.value === 'pick' ? idx.value + 1 : step.value === 'recap' ? total.value : 0))
const firstName = computed(() => voter.value?.name.split(' ')[0] ?? '')
const hero = computed(() => !!props.error || step.value === 'email' || step.value === 'done')
const missing = computed(() => steps.value.some(c => !picks.value[c.id]))
const labelOf = (c: PublicCriterion, value: string) => c.options?.find(o => o.value === value)?.label ?? '—'

// nominees' photos load while the voter types their email
usePhotos(() => props.survey.criteria.filter(c => c.pick === 'person').flatMap(c => (c.options ?? []).map(o => o.value)))
// one photo in a category turns its nominees into cards, one under the other, with a big square photo (initials for those without)
const withPhotos = computed(() => current.value?.pick === 'person' && options.value.some(o => photoOf(o.value)))
const recapPhotos = computed(() => steps.value.some(c => c.pick === 'person' && photoOf(picks.value[c.id])))

function go(next: Step, back = false) {
  dir.value = back ? 'back' : 'fwd'
  step.value = next
}
function focusStep() {
  ;(document.querySelector('[data-autofocus]') as HTMLElement | null)?.focus()
}

async function submitEmail() {
  emailError.value = ''
  already.value = false
  const value = email.value.trim()
  if (!/^\S+@\S+\.\S+$/.test(value)) { emailError.value = t('Enter a valid email address, e.g. firstname.lastname@company.com.', 'Saisissez une adresse email valide, par ex. prenom.nom@entreprise.com.'); return }
  checking.value = true
  try {
    const res = await api.checkVoter(props.survey.id, value)
    if (res.ok) {
      voter.value = { id: res.id, name: res.name, department: res.department }
      if (!steps.value.length) { emailError.value = t('There is no category you can vote in. Contact HR.', 'Aucune catégorie ne vous est ouverte. Contactez les RH.'); return }
      idx.value = 0
      go('pick')
    } else if (res.reason === 'unknown') {
      emailError.value = t('This email is not on the employee list. Check the spelling or contact HR.', 'Cet email ne figure pas dans la liste des employés. Vérifiez l’orthographe ou contactez les RH.')
    } else if (res.reason === 'already') {
      already.value = true
      emailError.value = res.name
        ? t('{name}, you have already voted. Thank you for taking part!', '{name}, vous avez déjà voté. Merci pour votre participation !', { name: res.name.split(' ')[0] })
        : t('You have already voted. Thank you for taking part!', 'Vous avez déjà voté. Merci pour votre participation !')
    } else if (res.reason === 'notyet') {
      emailError.value = t('Voting is not open yet.', 'Le vote n’est pas encore ouvert.')
    } else {
      emailError.value = t('This vote is closed.', 'Ce vote est clôturé.')
    }
  } catch {
    emailError.value = t('Could not connect. Check your network and try again.', 'Connexion impossible. Vérifiez votre réseau et réessayez.')
  } finally {
    checking.value = false
  }
}

function choose(o: PublicOption) {
  picks.value = { ...picks.value, [current.value!.id]: o.value }
}
function next() {
  if (!current.value || !picks.value[current.value.id]) return
  filter.value = ''
  if (fromRecap.value) { fromRecap.value = false; return go('recap') }
  if (idx.value < steps.value.length - 1) { dir.value = 'fwd'; idx.value++ }
  else go('recap')
}
function back() {
  filter.value = ''
  if (fromRecap.value) { fromRecap.value = false; return go('recap', true) }
  if (idx.value > 0) { dir.value = 'back'; idx.value-- }
  else go('email', true)
}
function edit(i: number) {
  fromRecap.value = true
  idx.value = i
  go('pick', true)
}

// arrow keys move the choice, as in any radio group
async function onArrows(e: KeyboardEvent) {
  const list = shown.value
  if (!list.length || !['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) return
  e.preventDefault()
  const at = list.findIndex(o => o.value === picks.value[current.value!.id])
  const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1
  const o = list[(at + d + list.length) % list.length]
  choose(o)
  await nextTick()
  ;(document.querySelector(`[data-option="${CSS.escape(o.value)}"]`) as HTMLElement | null)?.focus()
}
function onEnter(e: KeyboardEvent) {
  if (step.value === 'pick' && (e.target as HTMLElement).tagName !== 'INPUT') next()
}

async function submit() {
  submitting.value = true
  submitError.value = ''
  try {
    const chosen = Object.fromEntries(steps.value.map(c => [c.id, picks.value[c.id]]))
    const res = await api.submitPicks(props.survey.id, email.value, chosen)
    if (res.ok) go('done')
    else if (res.reason === 'already') submitError.value = t('A vote has already been recorded with this email.', 'Un vote a déjà été enregistré avec cet email.')
    else if (res.reason === 'picks') submitError.value = t('The nominees changed in the meantime. Reload the page to start again.', 'Les nommés ont changé entre-temps. Rechargez la page pour recommencer.')
    else if (res.reason === 'closed') submitError.value = t('The vote closed in the meantime.', 'Le vote a été clôturé entre-temps.')
    else submitError.value = t('Your vote could not be saved. Try again.', 'Le vote n’a pas pu être enregistré. Réessayez.')
  } catch {
    submitError.value = t('Could not connect. Your vote has not been sent yet: try again.', 'Connexion impossible. Votre vote n’est pas encore envoyé : réessayez.')
  } finally {
    submitting.value = false
  }
}

const initials = (n: string) => n.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()
</script>

<template>
  <main class="eclipse" @keydown.enter="onEnter">
    <div class="relative z-10 flex min-h-dvh flex-col lg:grid lg:grid-cols-[auto_minmax(0,1fr)]">
      <!-- the poster: whole on a desktop, its title and trophy on a phone, folded to the title once voting starts -->
      <figure class="eclipse-poster" :class="!hero && 'is-band'">
        <img src="/img/rewards-2026.webp" width="1024" height="1536" fetchpriority="high"
             :alt="t('MMC End of Year Rewards 2026: recognizing the stars behind our success. One MTN Champion, Human First Ambassador, Employee of the Year, Team Excellence. Vote for your champions. MoMo from MTN.', 'MMC End of Year Rewards 2026 : saluer les étoiles derrière notre réussite. One MTN Champion, Human First Ambassador, Employee of the Year, Team Excellence. Votez pour vos champions. MoMo from MTN.')" />
      </figure>

      <section class="relative mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pb-8 pt-4 sm:px-8 lg:min-h-dvh lg:max-w-[38rem] lg:justify-center lg:py-14">
        <div class="flex items-center gap-4">
          <div v-if="position" class="flex min-w-0 flex-1 items-center gap-3">
            <div class="flex flex-1 gap-1" aria-hidden="true">
              <span v-for="n in total" :key="n" class="h-1 flex-1 rounded-full transition-colors duration-500"
                    :class="n <= position ? 'bg-momo' : 'bg-white/15'" />
            </div>
            <span class="eclipse-num text-sm text-white/70" aria-live="polite">{{ position }}/{{ total }}</span>
          </div>
          <LangToggle tone="dark" class="ml-auto" />
        </div>

        <!-- unavailable -->
        <div v-if="error" class="my-auto py-10">
          <h1 class="eclipse-title text-[2.6rem] sm:text-6xl">{{ survey.title }}</h1>
          <p class="eclipse-serif mt-4 text-lg text-gold">Your Voice. Your Vote. Their Recognition.</p>
          <p class="mt-8 max-w-md text-lg leading-relaxed text-white/75">
            <template v-if="error === 'notyet'">{{ t('Voting opens on {d}. Come back then.', 'Le vote ouvrira le {d}. Revenez à ce moment-là.', { d: fmtDate(survey.starts_at) }) }}</template>
            <template v-else-if="error === 'closed'">{{ t('Voting is closed. Thank you to everyone who took part.', 'Le vote est clôturé. Merci à toutes celles et ceux qui ont participé.') }}</template>
            <template v-else-if="error === 'empty'">{{ t('This vote has no category yet. Come back a little later.', 'Ce vote n’a pas encore de catégorie. Revenez un peu plus tard.') }}</template>
            <template v-else>{{ t('Cannot reach the server. Check your connection, then reload the page.', 'Impossible de joindre le serveur. Vérifiez votre connexion puis rechargez la page.') }}</template>
          </p>
        </div>

        <Transition v-else :name="dir === 'fwd' ? 'slide-fwd' : 'slide-back'" mode="out-in" @after-enter="focusStep">
          <!-- 1. who is voting -->
          <form v-if="step === 'email'" key="email" class="flex flex-1 flex-col pt-6 lg:flex-none lg:pt-10" novalidate @submit.prevent="submitEmail">
            <h1 class="eclipse-title text-[2.7rem] sm:text-6xl lg:text-[4.25rem]">{{ t('Vote for your', 'Votez pour vos') }} <span class="text-momo">{{ t('champions', 'champions') }}</span></h1>
            <p class="eclipse-serif mt-4 text-lg text-gold sm:text-xl">Your Voice. Your Vote. Their Recognition.</p>
            <p class="mt-6 max-w-md text-[1.05rem] leading-relaxed text-white/75">
              {{ t('{n} awards, one choice for each, in under a minute.', '{n} prix, un choix pour chacun, en moins d’une minute.', { n: survey.criteria.length }) }}
            </p>
            <p v-if="survey.ends_at" class="mt-3 flex items-center gap-2 text-sm text-white/70">
              <Icon name="clock" :size="16" class="text-momo" />
              <span>{{ t('Voting open until', 'Vote ouvert jusqu’au') }} <strong class="font-semibold text-white">{{ fmtDate(survey.ends_at) }}</strong></span>
            </p>

            <div class="mt-8">
              <label for="a-email" class="block text-sm font-semibold">{{ t('Your work email', 'Votre email professionnel') }}</label>
              <div class="mt-2 sm:flex sm:gap-3">
                <input id="a-email" v-model="email" data-autofocus type="email" inputmode="email" autocomplete="email"
                       :placeholder="t('firstname.lastname@company.com', 'prenom.nom@entreprise.com')" class="field-eclipse sm:flex-1"
                       :aria-invalid="!!emailError" aria-describedby="a-email-msg" />
                <button class="btn-gold hidden shrink-0 sm:inline-flex" :disabled="checking || !email.trim()">
                  <span v-if="checking" class="size-4 animate-spin rounded-full border-2 border-black/25 border-t-black" />
                  {{ checking ? t('Checking…', 'Vérification…') : t('Next', 'Suivant') }}<Icon v-if="!checking" name="arrowRight" />
                </button>
              </div>
              <p id="a-email-msg" aria-live="polite" class="mt-3 min-h-5 text-sm leading-relaxed" :class="already ? 'text-gold' : 'text-[#ff9db0]'">
                <template v-if="emailError"><Icon :name="already ? 'check' : 'alert'" :size="16" class="-mt-0.5 mr-1.5 inline" />{{ emailError }}</template>
              </p>
            </div>

            <div class="mt-auto pt-6 sm:hidden">
              <button class="btn-gold w-full" :disabled="checking || !email.trim()">
                <span v-if="checking" class="size-4 animate-spin rounded-full border-2 border-black/25 border-t-black" />
                {{ checking ? t('Checking…', 'Vérification…') : t('Next', 'Suivant') }}<Icon v-if="!checking" name="arrowRight" />
              </button>
            </div>
          </form>

          <!-- 2. one award per screen -->
          <div v-else-if="step === 'pick' && current" :key="'pick-' + current.id" class="flex flex-1 flex-col pt-6 lg:flex-none lg:pt-8">
            <p v-if="idx === 0 && !fromRecap" class="text-white/70">{{ t('Hello {name},', 'Bonjour {name},', { name: firstName }) }}</p>
            <h1 class="eclipse-title mt-1 text-[2.4rem] sm:text-5xl">{{ current.label }}</h1>
            <p v-if="current.description" class="mt-3 max-w-md text-lg leading-relaxed text-white/75">{{ current.description }}</p>
            <p class="mt-2 text-sm text-white/70">
              {{ current.pick === 'department'
                ? t('Choose the department that deserves it. Yours is not in the list.', 'Choisissez le département qui le mérite. Le vôtre n’est pas dans la liste.')
                : t('Choose one of the nominees.', 'Choisissez l’un des nommés.') }}
            </p>

            <label v-if="options.length > 8" class="relative mt-5 block">
              <span class="sr-only">{{ t('Filter the nominees', 'Filtrer les nommés') }}</span>
              <Icon name="search" class="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/55" />
              <input v-model="filter" type="search" class="field-eclipse py-3 pl-12 text-base" :placeholder="t('Type a name…', 'Tapez un nom…')" />
            </label>

            <ul role="radiogroup" :aria-label="current.label" class="mt-5 grid grid-cols-1" :class="withPhotos ? 'gap-4 sm:max-w-md' : 'gap-2'" @keydown="onArrows">
              <li v-for="(o, i) in shown" :key="o.value">
                <button type="button" role="radio" class="nominee" :class="withPhotos && 'is-card'" :data-option="o.value"
                        :aria-checked="picks[current.id] === o.value"
                        :tabindex="picks[current.id] ? (picks[current.id] === o.value ? 0 : -1) : i === 0 ? 0 : -1"
                        :data-autofocus="(picks[current.id] ? picks[current.id] === o.value : i === 0) || undefined"
                        @click="choose(o)">
                  <template v-if="withPhotos">
                    <img v-if="photoOf(o.value)" :src="photoOf(o.value)!" alt="" class="nominee-card-photo" />
                    <span v-else class="nominee-card-photo nominee-card-initials" aria-hidden="true">{{ initials(o.label) }}</span>
                    <span class="nominee-card-body">
                      <span class="block truncate text-xl font-bold leading-tight">{{ o.label }}</span>
                      <span v-if="o.sub" class="mt-1 block truncate text-base text-white/65">{{ o.sub }}</span>
                    </span>
                  </template>
                  <template v-else>
                    <span class="nominee-mark">
                      <Icon v-if="current.pick === 'department'" name="building" :size="20" />
                      <template v-else>{{ initials(o.label) }}</template>
                    </span>
                    <span class="min-w-0 flex-1 leading-tight">
                      <span class="block truncate text-[1.05rem] font-bold">{{ o.label }}</span>
                      <span v-if="o.sub" class="mt-0.5 block truncate text-sm text-white/65">{{ o.sub }}</span>
                    </span>
                  </template>
                  <span class="nominee-dot" aria-hidden="true"><Icon v-if="picks[current.id] === o.value" name="check" :size="withPhotos ? 18 : 14" /></span>
                </button>
              </li>
              <li v-if="!shown.length" class="px-3 py-6 text-center text-white/65">{{ t('No nominee matches “{q}”.', 'Aucun nommé ne correspond à « {q} ».', { q: filter.trim() }) }}</li>
            </ul>

            <div class="mt-auto flex items-center justify-between gap-3 pt-8 lg:mt-10">
              <button type="button" class="btn-ghost-eclipse" @click="back"><Icon name="arrowLeft" />{{ t('Back', 'Retour') }}</button>
              <button type="button" class="btn-gold" :disabled="!picks[current.id]" @click="next">
                {{ fromRecap ? t('Confirm', 'Valider') : t('Next', 'Suivant') }}<Icon name="arrowRight" />
              </button>
            </div>
          </div>

          <!-- 3. summary -->
          <div v-else-if="step === 'recap'" key="recap" class="flex flex-1 flex-col pt-6 lg:flex-none lg:pt-8">
            <h1 class="eclipse-title text-[2.4rem] sm:text-5xl">{{ t('Your', 'Vos') }} <span class="text-momo">{{ t('champions', 'champions') }}</span></h1>
            <dl class="mt-6 divide-y divide-gold/25 border-y border-gold/25">
              <div v-for="(c, i) in steps" :key="c.id" class="flex items-center gap-3 py-3">
                <span v-if="recapPhotos" class="recap-mark" aria-hidden="true">
                  <Icon v-if="c.pick === 'department'" name="building" :size="18" />
                  <img v-else-if="photoOf(picks[c.id])" :src="photoOf(picks[c.id])!" alt="" class="size-full object-cover" />
                  <template v-else>{{ initials(labelOf(c, picks[c.id])) }}</template>
                </span>
                <div class="min-w-0 flex-1">
                  <dt class="eclipse-serif truncate text-sm text-gold">{{ c.label }}</dt>
                  <dd class="mt-0.5 truncate text-[1.05rem] font-bold">{{ picks[c.id] ? labelOf(c, picks[c.id]) : '—' }}</dd>
                </div>
                <button type="button" class="rounded-lg p-2 text-white/65 transition hover:bg-white/10 hover:text-white"
                        :aria-label="t('Change {c}', 'Modifier {c}', { c: c.label })" @click="edit(i)"><Icon name="edit" :size="18" /></button>
              </div>
            </dl>
            <p class="mt-5 flex gap-2.5 text-sm leading-relaxed text-white/70">
              <Icon name="alert" :size="18" class="mt-0.5 shrink-0 text-momo" />
              {{ t('Once sent, your vote is final: you will not be able to vote again.', 'Une fois envoyé, votre vote est définitif : vous ne pourrez plus voter.') }}
            </p>
            <p v-if="submitError" role="alert" class="mt-3 text-sm text-[#ff9db0]">{{ submitError }}</p>

            <div class="mt-auto flex items-center justify-between gap-3 pt-8 lg:mt-10">
              <button type="button" class="btn-ghost-eclipse" @click="idx = steps.length - 1; go('pick', true)"><Icon name="arrowLeft" />{{ t('Back', 'Retour') }}</button>
              <button type="button" class="btn-gold" :disabled="submitting || missing" @click="submit">
                <span v-if="submitting" class="size-4 animate-spin rounded-full border-2 border-black/25 border-t-black" />
                {{ submitting ? t('Sending…', 'Envoi…') : t('Send my vote', 'Envoyer mon vote') }}<Icon v-if="!submitting" name="check" />
              </button>
            </div>
          </div>

          <!-- 4. done: the eclipse lights up -->
          <div v-else-if="step === 'done'" key="done" class="my-auto py-10 text-center lg:text-left">
            <div class="eclipse-done mx-auto lg:mx-0"><Icon name="check" :size="40" /></div>
            <h1 class="eclipse-title mt-10 text-[2.6rem] sm:text-6xl">{{ t('Thank you, {name}!', 'Merci {name} !', { name: firstName }) }}</h1>
            <p class="mx-auto mt-4 max-w-sm text-lg text-white/75 lg:mx-0">{{ t('Your choices are recorded.', 'Vos choix sont enregistrés.') }}</p>
            <p class="eclipse-serif mt-10 text-lg text-gold">Your Voice. Your Vote. Their Recognition.</p>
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
</style>
