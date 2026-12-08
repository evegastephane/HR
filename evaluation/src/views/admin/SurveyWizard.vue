<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { AnimatePresence, motion } from 'motion-v'
import { api, loadSnapshot, type Snapshot } from '../../lib/api'
import { MAX_CATEGORIES, MIN_NOMINEES, POSTER_CATEGORIES, isAnnual, pickOf } from '../../lib/annual'
import { photoBusy, photoOf, pickPhoto, usePhotos } from '../../lib/photo'
import { fmtDate } from '../../lib/status'
import { toast } from '../../lib/toast'
import type { PickKind, SurveyKind } from '../../lib/types'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import ActionButton from '../../components/staff/ActionButton.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import SignTile from '../../components/staff/SignTile.vue'
import { pl, t } from '../../lib/i18n'

const props = defineProps<{ id?: string }>()
const router = useRouter()
const editing = computed(() => !!props.id)

// ---------- type: quarterly (criteria, eligible people) or annual (categories, nominees)
const kind = ref<SurveyKind>('quarterly')
const annual = computed(() => kind.value === 'annual')
const KINDS = computed(() => [
  { value: 'quarterly' as SurveyKind, icon: 'clipboard', label: t('Quarterly', 'Trimestriel'),
    text: t('Each voter rates one colleague from 1 to 5 on every criterion. Points add up.', 'Chaque votant note un collègue de 1 à 5 sur chaque critère. Les points s’additionnent.'),
    facts: [t('Scored criteria', 'Critères notés'), t('One colleague per voter', 'Un collègue par votant'), t('Ranking by total points', 'Classement au cumul des points')] },
  { value: 'annual' as SurveyKind, icon: 'trophy', label: t('Annual', 'Annuel'),
    text: t('One choice per award category, among the people HR nominates, plus the best department.', 'Un choix par catégorie de prix, parmi les personnes nommées par les RH, plus le meilleur département.'),
    facts: [t('Award categories', 'Catégories de prix'), t('People and departments nominated by HR', 'Personnes et départements nommés par les RH'), t('1 vote = 1 point', '1 vote = 1 point')] },
])
const kindName = computed(() => (annual.value ? t('Annual', 'Annuel') : t('Quarterly', 'Trimestriel')))
// the type is a radio group: arrows move the choice, as in any native radio group
const kindGroup = ref<HTMLElement | null>(null)
function kindKey(e: KeyboardEvent) {
  if (editing.value) return
  const d = ['ArrowDown', 'ArrowRight'].includes(e.key) ? 1 : ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 0
  if (!d) return
  e.preventDefault()
  const i = KINDS.value.findIndex(k => k.value === kind.value)
  kind.value = KINDS.value[(i + d + KINDS.value.length) % KINDS.value.length].value
  nextTick(() => kindGroup.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus())
}

const STEPS = computed(() => annual.value
  ? [t('Type', 'Type'), t('Details', 'Informations'), t('Categories', 'Catégories'), t('Nominees', 'Nommés'), t('Summary', 'Récapitulatif')]
  : [t('Type', 'Type'), t('Details', 'Informations'), t('Criteria', 'Critères'), t('Eligible people', 'Personnes éligibles'), t('Summary', 'Récapitulatif')])
const LAST = 4
const step = ref(0)
// steps slide in from the side they come from
const dir = ref(1)
watch(step, (v, old) => (dir.value = v > old ? 1 : -1))
const EASE = [0.16, 1, 0.3, 1] as const
const snap = ref<Snapshot | null>(null)
const loading = ref(true)
const saving = ref(false)
const locked = ref(false)

// ---------- form state
const title = ref('')
const startsAt = ref('')
const endsAt = ref('')
type Crit = { label: string; description: string }
const criteria = ref<Crit[]>([])
const excluded = ref(new Set<string>())
type Cat = { label: string; description: string; pick: PickKind; nominees: string[] }
const categories = ref<Cat[]>([])

// starter criteria, written in the language HR is using when the survey is created
const defaults = (): Crit[] => [
  { label: t('Punctuality', 'Ponctualité'), description: t('Arrives on time, meets deadlines.', 'Arrive à l’heure, respecte les délais.') },
  { label: t('Respect', 'Respect'), description: t('Courteous and considerate with everyone.', 'Courtois et attentif avec chacun.') },
  { label: t('Team spirit', 'Esprit d’équipe'), description: t('Helps others, shares what they know.', 'Aide les autres, partage ce qu’il ou elle sait.') },
  { label: t('Communication', 'Communication'), description: t('Speaks clearly, listens.', 'S’exprime clairement, écoute.') },
  { label: t('Reliability', 'Fiabilité'), description: t('You can count on them.', 'On peut compter sur lui ou elle.') },
  { label: t('Initiative', 'Initiative'), description: t('Suggests ideas, acts without waiting to be asked.', 'Propose, agit sans attendre qu’on demande.') },
]

const employees = computed(() => (snap.value?.employees ?? []).filter(e => e.active))
const departments = computed(() => [...new Set(employees.value.map(e => e.department).filter(Boolean))].sort((a, b) => a!.localeCompare(b!, 'fr')) as string[])
const names = computed(() => new Map((snap.value?.employees ?? []).map(e => [e.id, e.name])))
// department categories start with every department in the running; person categories start empty
const startNominees = (pick: PickKind) => (pick === 'department' ? [...departments.value] : [])

// datetime-local <-> ISO, in local time
const toLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const toIso = (v: string) => (v ? new Date(v).toISOString() : null)

const loadError = ref('')
async function init() {
  loadError.value = ''
  loading.value = true
  try {
    snap.value = await loadSnapshot()
  } catch (e: any) {
    loadError.value = e?.message || t('Network error.', 'Erreur réseau.')
    loading.value = false
    return
  }
  const s = snap.value
  if (props.id) {
    const survey = s.surveys.find(x => x.id === props.id)
    if (!survey) { router.replace('/admin/sondages'); return }
    locked.value = s.votes.some(v => v.survey_id === props.id)
    kind.value = survey.kind ?? 'quarterly'
    // the type is fixed once the survey exists: editing opens on the details
    step.value = 1
    title.value = survey.title
    startsAt.value = toLocal(new Date(survey.starts_at ?? survey.created_at))
    endsAt.value = survey.ends_at ? toLocal(new Date(survey.ends_at)) : ''
    const crit = s.criteria.filter(c => c.survey_id === props.id)
    if (annual.value) {
      categories.value = crit.map(c => ({ label: c.label, description: c.description ?? '', pick: pickOf(c),
        nominees: s.nominees.filter(n => n.criterion_id === c.id).map(n => n.value) }))
    } else {
      criteria.value = crit.map(c => ({ label: c.label, description: c.description ?? '' }))
      excluded.value = new Set(s.exclusions.filter(x => x.survey_id === props.id).map(x => x.employee_id))
    }
  } else {
    // start from the last survey of each type, so HR only adjusts
    const prevQ = s.surveys.find(x => !isAnnual(x))
    const prevCrit = prevQ ? s.criteria.filter(c => c.survey_id === prevQ.id) : []
    criteria.value = prevCrit.length ? prevCrit.map(c => ({ label: c.label, description: c.description ?? '' })) : defaults()
    if (prevQ) excluded.value = new Set(s.exclusions.filter(x => x.survey_id === prevQ.id).map(x => x.employee_id))
    const prevA = s.surveys.find(x => isAnnual(x))
    const prevCats = prevA ? s.criteria.filter(c => c.survey_id === prevA.id) : []
    categories.value = (prevCats.length
      ? prevCats.map(c => ({ label: c.label, description: c.description ?? '', pick: pickOf(c) }))
      : POSTER_CATEGORIES.map(c => ({ ...c, description: '' }))
    ).map(c => ({ ...c, nominees: startNominees(c.pick) }))
    const start = new Date(); start.setSeconds(0, 0)
    const end = new Date(start); end.setDate(end.getDate() + 7); end.setHours(18, 0, 0, 0)
    startsAt.value = toLocal(start)
    endsAt.value = toLocal(end)
  }
  loading.value = false
}
onMounted(init)

// ---------- step 2: details
const infoError = computed(() => {
  if (!title.value.trim()) return t('Give the survey a title.', 'Donnez un titre au sondage.')
  if (!startsAt.value) return t('Choose an opening date.', 'Choisissez une date d’ouverture.')
  if (endsAt.value && new Date(endsAt.value) <= new Date(startsAt.value)) return t('The closing date must be after the opening date.', 'La fermeture doit être après l’ouverture.')
  return ''
})

// ---------- step 3, quarterly: criteria
const newLabel = ref('')
const newDesc = ref('')
function addCrit() {
  if (!newLabel.value.trim()) return
  criteria.value.push({ label: newLabel.value.trim(), description: newDesc.value.trim() })
  newLabel.value = ''; newDesc.value = ''
}
function move<T>(l: T[], i: number, d: -1 | 1) {
  const j = i + d
  if (j < 0 || j >= l.length) return
  ;[l[i], l[j]] = [l[j], l[i]]
}
const critError = computed(() => criteria.value.some(c => !c.label.trim()) ? t('Every criterion needs a name.', 'Chaque critère doit avoir un nom.') : !criteria.value.length ? t('Add at least one criterion.', 'Ajoutez au moins un critère.') : '')

// ---------- step 3, annual: categories
const PICKS = computed(() => [
  { value: 'person' as PickKind, label: t('A person', 'Une personne') },
  { value: 'department' as PickKind, label: t('A department', 'Un département') },
])
const newCat = ref('')
const newPick = ref<PickKind>('person')
function addCat() {
  if (!newCat.value.trim() || categories.value.length >= MAX_CATEGORIES) return
  categories.value.push({ label: newCat.value.trim(), description: '', pick: newPick.value, nominees: startNominees(newPick.value) })
  newCat.value = ''
}
function setPick(c: Cat, pick: PickKind) {
  if (c.pick === pick) return
  c.pick = pick
  c.nominees = startNominees(pick)
}
const catError = computed(() => {
  if (!categories.value.length) return t('Add at least one category.', 'Ajoutez au moins une catégorie.')
  if (categories.value.some(c => !c.label.trim())) return t('Every category needs a name.', 'Chaque catégorie doit avoir un nom.')
  if (categories.value.length > MAX_CATEGORIES) return t('At most {n} categories.', '{n} catégories au plus.', { n: MAX_CATEGORIES })
  return ''
})

// ---------- step 4, quarterly: eligible people
const q = ref('')
const dept = ref('')
const filtered = computed(() => {
  const n = q.value.trim().toLowerCase()
  return employees.value.filter(e => (!dept.value || e.department === dept.value) && (!n || `${e.name} ${e.email}`.toLowerCase().includes(n)))
})
const eligibleCount = computed(() => employees.value.filter(e => !excluded.value.has(e.id)).length)
function toggle(id: string, on: boolean) {
  const s = new Set(excluded.value)
  on ? s.delete(id) : s.add(id)
  excluded.value = s
}
function setAll(on: boolean) {
  const s = new Set(excluded.value)
  filtered.value.forEach(e => (on ? s.delete(e.id) : s.add(e.id)))
  excluded.value = s
}

// ---------- step 4, annual: nominees, one category at a time
const catIndex = ref(0)
watch(() => categories.value.length, n => { if (catIndex.value >= n) catIndex.value = Math.max(0, n - 1) })
const cat = computed(() => categories.value[catIndex.value])
const nomineeChoices = computed(() => {
  if (!cat.value) return []
  if (cat.value.pick === 'department') return departments.value.map(d => ({ value: d, label: d, sub: t('{n} employee{s}', '{n} employé{s}', { n: employees.value.filter(e => e.department === d).length, s: pl(employees.value.filter(e => e.department === d).length) }) }))
  return filtered.value.map(e => ({ value: e.id, label: e.name, sub: e.department ?? t('No department', 'Sans département') }))
})
function nominate(value: string, on: boolean) {
  const c = cat.value
  c.nominees = on ? [...new Set([...c.nominees, value])] : c.nominees.filter(v => v !== value)
}
function nominateAll(on: boolean) {
  const c = cat.value
  const shown = nomineeChoices.value.map(o => o.value)
  c.nominees = on ? [...new Set([...c.nominees, ...shown])] : c.nominees.filter(v => !shown.includes(v))
}
// people who left the staff list no longer count as nominees
const validNominees = (c: Cat) => (c.pick === 'department' ? c.nominees.filter(v => departments.value.includes(v)) : c.nominees.filter(v => employees.value.some(e => e.id === v)))
const nomError = computed(() => {
  const i = categories.value.findIndex(c => validNominees(c).length < MIN_NOMINEES)
  return i < 0 ? '' : t('“{c}” needs at least {n} nominees.', '« {c} » a besoin d’au moins {n} nommés.', { c: categories.value[i].label, n: MIN_NOMINEES })
})
const nomineeNames = (c: Cat) => validNominees(c).map(v => (c.pick === 'department' ? v : names.value.get(v) ?? '—'))
// nominated people can get a photo, saved at once on the person (not on the survey)
usePhotos(() => categories.value.filter(c => c.pick === 'person').flatMap(c => c.nominees))

// ---------- navigation
const canNext = computed(() => annual.value
  ? [true, !infoError.value, !catError.value, !nomError.value, true][step.value]
  : [true, !infoError.value, !critError.value, eligibleCount.value > 0, true][step.value])
function next() {
  if (!canNext.value) {
    const msg = annual.value
      ? ['', infoError.value, catError.value, nomError.value][step.value]
      : ['', infoError.value, critError.value, t('At least one person must be eligible.', 'Au moins une personne doit être éligible.')][step.value]
    return toast(msg, 'bad')
  }
  step.value++
}

// ---------- save
async function save() {
  saving.value = true
  try {
    const fields = { title: title.value.trim(), starts_at: toIso(startsAt.value)!, ends_at: toIso(endsAt.value) }
    let id = props.id
    const s = snap.value!
    if (id) {
      await api.update('surveys', { id }, fields)
      for (const n of s.nominees.filter(n => n.survey_id === id)) await api.remove('nominees', n)
      for (const c of s.criteria.filter(c => c.survey_id === id)) await api.remove('criteria', { id: c.id })
      for (const x of s.exclusions.filter(x => x.survey_id === id)) await api.remove('survey_exclusions', { survey_id: id, employee_id: x.employee_id })
    } else {
      const [created] = await api.insert('surveys', [{ ...fields, kind: kind.value, active: true }])
      id = created.id
    }
    if (annual.value) {
      const created = await api.insert('criteria', categories.value.map((c, position) =>
        ({ survey_id: id, label: c.label.trim(), description: c.description.trim() || null, position, pick: c.pick })))
      const rows = created.flatMap((cr, i) => validNominees(categories.value[i]).map(value => ({ survey_id: id!, criterion_id: cr.id, value })))
      if (rows.length) await api.insert('nominees', rows)
    } else {
      await api.insert('criteria', criteria.value.map((c, position) => ({ survey_id: id, label: c.label.trim(), description: c.description.trim() || null, position })))
      const valid = new Set(employees.value.map(e => e.id))
      const ex = [...excluded.value].filter(e => valid.has(e))
      if (ex.length) await api.insert('survey_exclusions', ex.map(employee_id => ({ survey_id: id!, employee_id })))
    }
    toast(editing.value ? t('Survey updated', 'Sondage mis à jour') : t('Survey created', 'Sondage créé'))
    router.replace(`/admin/sondages/${id}`)
  } catch (e: any) {
    toast(e?.message || t('Could not save.', 'Enregistrement impossible.'), 'bad')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-[760px]">
    <PageHeader :title="editing ? t('Edit survey', 'Modifier le sondage') : t('New survey', 'Nouveau sondage')"
                :back="editing ? { to: `/admin/sondages/${id}`, label: t('Back to the survey', 'Retour au sondage') } : { to: '/admin/sondages', label: t('All surveys', 'Tous les sondages') }"
                :description="t('{k} · step {n} of {m} · {s}', '{k} · étape {n} sur {m} · {s}', { k: kindName, n: step + 1, m: STEPS.length, s: STEPS[step] })" />

    <!-- route sign: done in blue, here in yellow, ahead in soft -->
    <ol class="mt-5 grid grid-cols-5 gap-px overflow-hidden rounded-lg border border-line bg-line" :aria-label="t('Steps', 'Étapes')">
      <li v-for="(label, i) in STEPS" :key="i" class="bg-white">
        <button type="button" :disabled="i > step || loading || locked" :aria-current="i === step ? 'step' : undefined"
                class="flex h-11 w-full items-center gap-2 px-2.5 text-left transition-colors duration-150 enabled:hover:bg-subtle disabled:cursor-default sm:px-3"
                @click="step = i">
          <span class="fig grid size-6 shrink-0 place-items-center rounded-[4px] text-meta font-bold transition-colors duration-200"
                :class="i === step ? 'bg-momo text-brand-deep' : i < step ? 'bg-brand text-white' : 'bg-brand-soft text-brand'">
            <Icon v-if="i < step" name="check" :size="13" /><template v-else>{{ i + 1 }}</template>
          </span>
          <span class="hidden min-w-0 truncate text-body font-semibold sm:block" :class="i === step ? 'text-brand-deep' : i < step ? 'text-ink' : 'text-muted'">{{ label }}</span>
        </button>
      </li>
    </ol>

    <StateError v-if="loadError" class="mt-4" :message="loadError" @retry="init" />
    <div v-else-if="loading" class="skel mt-4 h-72" aria-busy="true" />

    <section v-else-if="locked" class="panel mt-4 flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center">
      <SignTile icon="lock" tone="soft" size="md" />
      <div class="min-w-0 flex-1">
        <h2 class="h-sec">{{ t('This survey has already received votes', 'Ce sondage a déjà reçu des votes') }}</h2>
        <p class="mt-0.5 text-body text-muted">{{ t('It can no longer be edited. Its closing time can still change on the survey page.', 'Il ne peut plus être modifié. Son heure de clôture reste modifiable sur la page du sondage.') }}</p>
      </div>
      <RouterLink :to="`/admin/sondages/${id}`" class="btn-quiet">{{ t('Back to the survey', 'Retour au sondage') }}</RouterLink>
    </section>

    <section v-else class="panel mt-4 overflow-hidden">
      <AnimatePresence mode="wait" :initial="false">
        <motion.div :key="step" :initial="{ opacity: 0, x: 14 * dir }" :animate="{ opacity: 1, x: 0 }" :exit="{ opacity: 0, x: -10 * dir }"
                    :transition="{ duration: 0.22, ease: EASE }">

          <!-- 1. type -->
          <div v-if="step === 0" class="p-4 sm:p-5">
            <h2 id="kind-title" class="h-sec">{{ t('Type of survey', 'Type de sondage') }}</h2>
            <p class="mt-0.5 text-body text-muted">{{ editing
              ? t('The type is set when the survey is created.', 'Le type est fixé à la création du sondage.')
              : t('It decides what voters do and how the results add up.', 'Il décide de ce que font les votants et de la façon dont les résultats se comptent.') }}</p>
            <div ref="kindGroup" role="radiogroup" aria-labelledby="kind-title" class="-mx-4 -mb-4 mt-4 divide-y divide-line border-t border-line sm:-mx-5 sm:-mb-5" @keydown="kindKey">
              <button v-for="k in KINDS" :key="k.value" type="button" role="radio" :aria-checked="kind === k.value" :tabindex="kind === k.value ? 0 : -1"
                      :disabled="editing && kind !== k.value"
                      class="flex w-full items-start gap-3.5 px-4 py-4 text-left transition-colors duration-150 disabled:opacity-45 sm:px-5"
                      :class="kind === k.value ? 'bg-brand-soft/60' : 'enabled:hover:bg-subtle'" @click="kind = k.value">
                <SignTile :icon="k.icon" :tone="kind === k.value ? 'yellow' : 'soft'" size="md" />
                <span class="min-w-0 flex-1">
                  <span class="block text-sec font-semibold" :class="kind === k.value && 'text-brand-deep'">{{ k.label }}</span>
                  <span class="mt-0.5 block max-w-[58ch] text-body text-muted">{{ k.text }}</span>
                  <span class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-meta font-semibold text-ink">
                    <span v-for="f in k.facts" :key="f" class="inline-flex items-center gap-1"><Icon name="check" :size="13" class="text-brand" />{{ f }}</span>
                  </span>
                </span>
                <span aria-hidden="true" class="mt-2 grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors duration-150"
                      :class="kind === k.value ? 'border-brand' : 'border-field'">
                  <span class="size-2.5 rounded-full bg-brand transition-transform duration-200 ease-out-expo" :class="kind === k.value ? 'scale-100' : 'scale-0'" />
                </span>
              </button>
            </div>
          </div>

          <!-- 2. details -->
          <div v-else-if="step === 1" class="space-y-4 p-4 sm:p-5">
            <div>
              <h2 class="h-sec">{{ t('Details', 'Informations') }}</h2>
              <p class="mt-0.5 text-body text-muted">{{ t('Employees see the title. Voting is only possible between these two times.', 'Le titre est affiché aux employés. Le vote n’est possible qu’entre ces deux moments.') }}</p>
            </div>
            <label class="lbl">{{ t('Title', 'Titre') }}
              <input v-model="title" class="field mt-1.5 font-normal" :placeholder="annual ? 'MMC End of Year Rewards 2027' : 'Fintech HR Day 2027'" autofocus />
            </label>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="lbl">{{ t('Opens', 'Ouverture') }}
                <input v-model="startsAt" type="datetime-local" class="field mt-1.5 font-normal" />
              </label>
              <label class="lbl">{{ t('Closes', 'Clôture') }} <span class="font-normal text-muted">{{ t('(optional)', '(facultatif)') }}</span>
                <input v-model="endsAt" type="datetime-local" class="field mt-1.5 font-normal" :min="startsAt" />
              </label>
            </div>
            <p class="hint">{{ t('Without a closing time, the vote runs until you end it by hand.', 'Sans heure de clôture, le vote dure jusqu’à ce que vous le terminiez à la main.') }}</p>
            <p v-if="title && infoError" class="flex items-center gap-1.5 font-semibold text-bad" role="alert"><Icon name="alert" :size="15" />{{ infoError }}</p>
          </div>

          <!-- 3a. criteria (quarterly) -->
          <div v-else-if="step === 2 && !annual" class="p-4 sm:p-5">
            <h2 class="h-sec">{{ t('Criteria', 'Critères') }} <span class="fig ml-1 font-medium text-muted">{{ criteria.length }}</span></h2>
            <p class="mt-0.5 text-body text-muted">{{ t('Each criterion is scored from 1 to 5, one screen per criterion, in this order. 5 or 6 is ideal.', 'Chaque critère est noté de 1 à 5, un écran par critère, dans cet ordre. 5 ou 6, c’est idéal.') }}</p>

            <ol class="-mx-4 mt-4 divide-y divide-line border-y border-line sm:-mx-5">
              <li v-for="(c, i) in criteria" :key="i" class="flex items-start gap-2.5 py-2 pl-4 pr-2.5 transition-colors duration-150 focus-within:bg-brand-soft/40 sm:pl-5 sm:pr-3.5">
                <span class="fig mt-1.5 grid size-6 shrink-0 place-items-center rounded-[4px] bg-brand-soft text-meta font-semibold text-brand">{{ i + 1 }}</span>
                <div class="min-w-0 flex-1">
                  <input v-model="c.label" class="h-8 w-full rounded-md border border-transparent bg-transparent px-2 font-semibold transition-colors duration-150 hover:border-line focus:border-brand focus:bg-white focus:outline-none"
                         :aria-label="t('Criterion {n} name', 'Nom du critère {n}', { n: i + 1 })" :placeholder="t('Criterion name', 'Nom du critère')" />
                  <input v-model="c.description" class="h-7 w-full rounded-md border border-transparent bg-transparent px-2 text-meta text-muted transition-colors duration-150 hover:border-line focus:border-brand focus:bg-white focus:text-ink focus:outline-none"
                         :aria-label="t('Criterion {n} explanation', 'Explication du critère {n}', { n: i + 1 })" :placeholder="t('Short explanation (optional)', 'Explication courte (facultatif)')" />
                </div>
                <div class="flex shrink-0 items-center pt-0.5">
                  <button type="button" class="btn-icon disabled:pointer-events-none disabled:opacity-30" :disabled="i === 0" :aria-label="t('Move up', 'Monter')" @click="move(criteria, i, -1)"><Icon name="up" :size="16" /></button>
                  <button type="button" class="btn-icon disabled:pointer-events-none disabled:opacity-30" :disabled="i === criteria.length - 1" :aria-label="t('Move down', 'Descendre')" @click="move(criteria, i, 1)"><Icon name="down" :size="16" /></button>
                  <button type="button" class="btn-icon hover:bg-bad-soft hover:text-bad" :aria-label="t('Delete {n}', 'Supprimer {n}', { n: c.label })" @click="criteria.splice(i, 1)"><Icon name="trash" :size="16" /></button>
                </div>
              </li>
              <li v-if="!criteria.length" class="px-4 py-6 text-center text-muted">{{ t('No criterion yet: add the first one below.', 'Aucun critère : ajoutez le premier ci-dessous.') }}</li>
            </ol>

            <form class="mt-4 grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]" @submit.prevent="addCrit">
              <input v-model="newLabel" class="field" :placeholder="t('New criterion (e.g. Creativity)', 'Nouveau critère (ex. Créativité)')" :aria-label="t('New criterion name', 'Nom du nouveau critère')" />
              <input v-model="newDesc" class="field" :placeholder="t('Explanation (optional)', 'Explication (facultatif)')" :aria-label="t('New criterion explanation', 'Explication du nouveau critère')" />
              <button class="btn-quiet" :disabled="!newLabel.trim()"><Icon name="plus" :size="15" />{{ t('Add', 'Ajouter') }}</button>
            </form>
            <p v-if="critError" class="mt-2 text-meta font-semibold text-bad">{{ critError }}</p>
          </div>

          <!-- 3b. categories (annual) -->
          <div v-else-if="step === 2" class="p-4 sm:p-5">
            <h2 class="h-sec">{{ t('Categories', 'Catégories') }} <span class="fig ml-1 font-medium text-muted">{{ categories.length }}</span></h2>
            <p class="mt-0.5 text-body text-muted">{{ t('One award per category, one screen each for the voter. A category elects either a person or a department.', 'Un prix par catégorie, un écran chacune pour le votant. Une catégorie élit soit une personne, soit un département.') }}</p>

            <ol class="-mx-4 mt-4 divide-y divide-line border-y border-line sm:-mx-5">
              <li v-for="(c, i) in categories" :key="i" class="flex flex-wrap items-start gap-2.5 py-2 pl-4 pr-2.5 transition-colors duration-150 focus-within:bg-brand-soft/40 sm:flex-nowrap sm:pl-5 sm:pr-3.5">
                <SignTile :icon="c.pick === 'department' ? 'building' : 'user'" tone="soft" size="xs" class="mt-1.5" />
                <div class="min-w-0 flex-1">
                  <input v-model="c.label" class="h-8 w-full rounded-md border border-transparent bg-transparent px-2 font-semibold transition-colors duration-150 hover:border-line focus:border-brand focus:bg-white focus:outline-none"
                         :aria-label="t('Category {n} name', 'Nom de la catégorie {n}', { n: i + 1 })" :placeholder="t('Category name', 'Nom de la catégorie')" />
                  <input v-model="c.description" class="h-7 w-full rounded-md border border-transparent bg-transparent px-2 text-meta text-muted transition-colors duration-150 hover:border-line focus:border-brand focus:bg-white focus:text-ink focus:outline-none"
                         :aria-label="t('Category {n} explanation', 'Explication de la catégorie {n}', { n: i + 1 })" :placeholder="t('What it rewards (optional)', 'Ce qu’elle récompense (facultatif)')" />
                </div>
                <div class="flex w-full shrink-0 items-center justify-between gap-1 pl-8 pt-0.5 sm:w-auto sm:pl-0">
                  <select :value="c.pick" class="field h-8 w-auto text-meta" :aria-label="t('{c} elects', '{c} élit', { c: c.label })" @change="setPick(c, ($event.target as HTMLSelectElement).value as PickKind)">
                    <option v-for="p in PICKS" :key="p.value" :value="p.value">{{ p.label }}</option>
                  </select>
                  <span class="flex items-center">
                    <button type="button" class="btn-icon disabled:pointer-events-none disabled:opacity-30" :disabled="i === 0" :aria-label="t('Move up', 'Monter')" @click="move(categories, i, -1)"><Icon name="up" :size="16" /></button>
                    <button type="button" class="btn-icon disabled:pointer-events-none disabled:opacity-30" :disabled="i === categories.length - 1" :aria-label="t('Move down', 'Descendre')" @click="move(categories, i, 1)"><Icon name="down" :size="16" /></button>
                    <button type="button" class="btn-icon hover:bg-bad-soft hover:text-bad" :aria-label="t('Delete {n}', 'Supprimer {n}', { n: c.label })" @click="categories.splice(i, 1)"><Icon name="trash" :size="16" /></button>
                  </span>
                </div>
              </li>
              <li v-if="!categories.length" class="px-4 py-6 text-center text-muted">{{ t('No category yet: add the first one below.', 'Aucune catégorie : ajoutez la première ci-dessous.') }}</li>
            </ol>

            <form v-if="categories.length < MAX_CATEGORIES" class="mt-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]" @submit.prevent="addCat">
              <input v-model="newCat" class="field" :placeholder="t('New category (e.g. Rising Star)', 'Nouvelle catégorie (ex. Révélation de l’année)')" :aria-label="t('New category name', 'Nom de la nouvelle catégorie')" />
              <select v-model="newPick" class="field w-auto" :aria-label="t('The new category elects', 'La nouvelle catégorie élit')">
                <option v-for="p in PICKS" :key="p.value" :value="p.value">{{ p.label }}</option>
              </select>
              <button class="btn-quiet" :disabled="!newCat.trim()"><Icon name="plus" :size="15" />{{ t('Add', 'Ajouter') }}</button>
            </form>
            <p v-if="catError" class="mt-2 text-meta font-semibold text-bad">{{ catError }}</p>
          </div>

          <!-- 4a. eligible people (quarterly) -->
          <div v-else-if="step === 3 && !annual" class="p-4 sm:p-5">
            <div class="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 class="h-sec">{{ t('Who can be voted for', 'Qui peut être voté') }}</h2>
                <p class="mt-0.5 max-w-[58ch] text-body text-muted">{{ t('Untick directors, temporary staff, interns or anyone to leave out. Everyone can still vote.', 'Décochez les directeurs, temporaires, stagiaires ou toute personne à écarter. Tout le monde peut quand même voter.') }}</p>
              </div>
              <p class="fig shrink-0 font-semibold text-brand-deep">{{ t('{a} of {b}', '{a} sur {b}', { a: eligibleCount, b: employees.length }) }}</p>
            </div>

            <div class="mt-3 flex flex-wrap gap-2">
              <label class="relative min-w-48 flex-1">
                <span class="sr-only">{{ t('Search for an employee', 'Rechercher un employé') }}</span>
                <Icon name="search" :size="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input v-model="q" type="search" class="field pl-9" :placeholder="t('Search', 'Rechercher')" />
              </label>
              <select v-model="dept" class="field w-auto" :aria-label="t('Department', 'Département')">
                <option value="">{{ t('All departments', 'Tous les départements') }}</option>
                <option v-for="d in departments" :key="d" :value="d">{{ d }}</option>
              </select>
              <button type="button" class="btn-ghost" @click="setAll(true)">{{ t('Tick all', 'Tout cocher') }}</button>
              <button type="button" class="btn-ghost" @click="setAll(false)">{{ t('Untick all', 'Tout décocher') }}</button>
            </div>

            <ul class="-mx-4 -mb-4 mt-4 grid max-h-[26rem] overflow-y-auto border-t border-line sm:-mx-5 sm:-mb-5 sm:grid-cols-2">
              <li v-for="e in filtered" :key="e.id">
                <label class="flex cursor-pointer items-center gap-3 px-4 py-2 transition-colors duration-150 hover:bg-subtle sm:px-5">
                  <input type="checkbox" class="check" :checked="!excluded.has(e.id)" @change="toggle(e.id, ($event.target as HTMLInputElement).checked)" />
                  <span class="min-w-0 flex-1 leading-tight">
                    <span class="block truncate font-semibold" :class="excluded.has(e.id) && 'text-muted line-through decoration-muted/50'">{{ e.name }}</span>
                    <span class="block truncate text-meta text-muted">{{ e.department ?? t('No department', 'Sans département') }}</span>
                  </span>
                  <span v-if="excluded.has(e.id)" class="pill shrink-0 bg-subtle text-muted ring-1 ring-line">{{ t('Left out', 'Écarté') }}</span>
                </label>
              </li>
              <li v-if="!filtered.length" class="col-span-full px-3 py-6 text-center text-muted">
                {{ employees.length ? t('No employee matches.', 'Aucun employé ne correspond.') : t('No employees yet: add them on the Employees page first.', 'Aucun employé : ajoutez-les d’abord dans la page Employés.') }}
              </li>
            </ul>
          </div>

          <!-- 4b. nominees (annual), one category at a time -->
          <div v-else-if="step === 3" class="p-4 sm:p-5">
            <h2 class="h-sec">{{ t('Nominees', 'Nommés') }}</h2>
            <p class="mt-0.5 max-w-[62ch] text-body text-muted">{{ t('Voters pick one nominee per category. Nobody can choose themselves or their own department.', 'Le votant choisit un nommé par catégorie. Personne ne peut se choisir soi-même ni choisir son propre département.') }}</p>

            <div role="tablist" :aria-label="t('Categories', 'Catégories')" class="-mx-4 mt-3 flex overflow-x-auto border-b border-line px-2 sm:-mx-5 sm:px-3">
              <button v-for="(c, i) in categories" :key="i" type="button" role="tab" :aria-selected="i === catIndex"
                      class="relative flex h-10 shrink-0 items-center gap-1.5 px-2.5 text-body font-semibold transition-colors duration-150"
                      :class="i === catIndex ? 'text-brand-deep' : 'text-muted hover:text-ink'" @click="catIndex = i; q = ''; dept = ''">
                <Icon :name="c.pick === 'department' ? 'building' : 'user'" :size="14" />
                <span class="max-w-[12rem] truncate">{{ c.label || t('Untitled', 'Sans nom') }}</span>
                <span class="fig font-medium" :class="validNominees(c).length < MIN_NOMINEES ? 'text-bad' : 'text-muted'">{{ validNominees(c).length }}</span>
                <motion.span v-if="i === catIndex" layout-id="nominee-tab" aria-hidden="true" class="absolute inset-x-1.5 -bottom-px h-[3px] rounded-full bg-momo"
                             :transition="{ type: 'spring', stiffness: 520, damping: 44 }" />
              </button>
            </div>

            <template v-if="cat">
              <div class="mt-3 flex flex-wrap items-center gap-2">
                <template v-if="cat.pick === 'person'">
                  <label class="relative min-w-48 flex-1">
                    <span class="sr-only">{{ t('Search for an employee', 'Rechercher un employé') }}</span>
                    <Icon name="search" :size="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                    <input v-model="q" type="search" class="field pl-9" :placeholder="t('Search', 'Rechercher')" />
                  </label>
                  <select v-model="dept" class="field w-auto" :aria-label="t('Department', 'Département')">
                    <option value="">{{ t('All departments', 'Tous les départements') }}</option>
                    <option v-for="d in departments" :key="d" :value="d">{{ d }}</option>
                  </select>
                </template>
                <p v-else class="min-w-0 flex-1 text-body text-muted">{{ t('Departments in the running for this award.', 'Départements en lice pour ce prix.') }}</p>
                <button type="button" class="btn-ghost" @click="nominateAll(true)">{{ t('Tick all', 'Tout cocher') }}</button>
                <button type="button" class="btn-ghost" @click="nominateAll(false)">{{ t('Untick all', 'Tout décocher') }}</button>
              </div>
              <p v-if="cat.pick === 'person'" class="hint mt-2 flex items-start gap-1.5">
                <Icon name="camera" :size="14" class="mt-px shrink-0 text-brand" />
                {{ t('Add a photo to each nominee: voters see it next to the name. It is saved at once and kept for the next surveys.', 'Ajoutez une photo à chaque nommé : les votants la voient à côté du nom. Elle est enregistrée tout de suite et resservira aux prochains sondages.') }}
              </p>

              <ul class="-mx-4 -mb-4 mt-3 grid max-h-[24rem] overflow-y-auto border-t border-line sm:-mx-5 sm:-mb-5 sm:grid-cols-2">
                <li v-for="o in nomineeChoices" :key="o.value" class="flex items-center transition-colors duration-150 hover:bg-subtle">
                  <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 pl-4 sm:pl-5"
                         :class="cat.pick === 'person' && cat.nominees.includes(o.value) ? 'pr-2' : 'pr-4 sm:pr-5'">
                    <input type="checkbox" class="check" :checked="cat.nominees.includes(o.value)" @change="nominate(o.value, ($event.target as HTMLInputElement).checked)" />
                    <span class="min-w-0 flex-1 leading-tight">
                      <span class="block truncate font-semibold">{{ o.label }}</span>
                      <span class="block truncate text-meta text-muted">{{ o.sub }}</span>
                    </span>
                    <span v-if="cat.pick === 'department' && cat.nominees.includes(o.value)" class="pill shrink-0 bg-brand-soft text-brand-deep">{{ t('Nominated', 'Nommé') }}</span>
                  </label>
                  <!-- a nominated person: their photo, or a slot to add one -->
                  <button v-if="cat.pick === 'person' && cat.nominees.includes(o.value)" type="button" :disabled="photoBusy.has(o.value)"
                          class="relative mr-4 grid shrink-0 place-items-center rounded-md transition-colors duration-150 sm:mr-5"
                          :class="photoOf(o.value) ? 'size-9 ring-1 ring-line hover:ring-brand' : 'h-8 grid-flow-col gap-1.5 border border-dashed border-field px-2 text-meta font-semibold text-muted hover:border-brand hover:text-brand'"
                          :aria-label="photoOf(o.value) ? t('Change the photo of {n}', 'Changer la photo de {n}', { n: o.label }) : t('Add a photo of {n}', 'Ajouter une photo de {n}', { n: o.label })"
                          :title="photoOf(o.value) ? t('Change the photo', 'Changer la photo') : undefined"
                          @click="pickPhoto(o.value)">
                    <img v-if="photoOf(o.value)" :src="photoOf(o.value)!" alt="" class="size-full rounded-md object-cover" />
                    <template v-else><Icon name="camera" :size="14" />{{ t('Photo', 'Photo') }}</template>
                    <span v-if="photoBusy.has(o.value)" class="absolute inset-0 grid place-items-center rounded-md bg-white/80">
                      <span class="size-4 animate-spin rounded-full border-2 border-brand/25 border-t-brand" />
                    </span>
                  </button>
                </li>
                <li v-if="!nomineeChoices.length" class="col-span-full px-3 py-6 text-center text-muted">
                  {{ cat.pick === 'department'
                    ? t('No department yet: add departments to employees first.', 'Aucun département : renseignez d’abord le département des employés.')
                    : employees.length ? t('No employee matches.', 'Aucun employé ne correspond.') : t('No employees yet: add them on the Employees page first.', 'Aucun employé : ajoutez-les d’abord dans la page Employés.') }}
                </li>
              </ul>
            </template>
          </div>

          <!-- 5. summary -->
          <div v-else class="p-4 sm:p-5">
            <h2 class="h-sec">{{ t('Summary', 'Récapitulatif') }}</h2>
            <dl class="-mx-4 mt-3 divide-y divide-line border-y border-line sm:-mx-5">
              <div class="flex flex-wrap justify-between gap-2 px-4 py-2.5 sm:px-5"><dt class="text-muted">{{ t('Type', 'Type') }}</dt><dd class="font-semibold">{{ kindName }}</dd></div>
              <div class="flex flex-wrap justify-between gap-2 px-4 py-2.5 sm:px-5"><dt class="text-muted">{{ t('Title', 'Titre') }}</dt><dd class="font-bold text-brand-deep">{{ title }}</dd></div>
              <div class="flex flex-wrap justify-between gap-2 px-4 py-2.5 sm:px-5"><dt class="text-muted">{{ t('Opens', 'Ouverture') }}</dt><dd class="font-semibold">{{ fmtDate(toIso(startsAt)) }}</dd></div>
              <div class="flex flex-wrap justify-between gap-2 px-4 py-2.5 sm:px-5"><dt class="text-muted">{{ t('Closes', 'Clôture') }}</dt><dd class="font-semibold">{{ endsAt ? fmtDate(toIso(endsAt)) : t('None: ends by hand', 'Aucune : fin manuelle') }}</dd></div>
              <template v-if="annual">
                <div v-for="c in categories" :key="c.label" class="flex gap-3 px-4 py-2.5 sm:px-5">
                  <SignTile :icon="c.pick === 'department' ? 'building' : 'user'" tone="soft" size="xs" />
                  <div class="min-w-0 flex-1">
                    <dt class="flex flex-wrap items-baseline justify-between gap-x-2">
                      <span class="font-semibold">{{ c.label }}</span>
                      <span class="fig text-meta text-muted">{{ t('{n} nominee{s}', '{n} nommé{s}', { n: validNominees(c).length, s: pl(validNominees(c).length) }) }}</span>
                    </dt>
                    <dd class="mt-0.5 text-meta text-muted">{{ nomineeNames(c).join(', ') }}</dd>
                  </div>
                </div>
              </template>
              <template v-else>
                <div class="px-4 py-2.5 sm:px-5">
                  <dt class="text-muted">{{ t('Criteria', 'Critères') }} <span class="fig">({{ criteria.length }})</span></dt>
                  <dd class="mt-2 flex flex-wrap gap-1.5">
                    <span v-for="(c, i) in criteria" :key="c.label" class="inline-flex h-6 items-center gap-1.5 rounded-md bg-brand-soft pl-1 pr-2 font-semibold text-brand-deep">
                      <span class="fig grid size-4 place-items-center rounded-[3px] bg-white text-[10px] text-brand">{{ i + 1 }}</span>{{ c.label }}
                    </span>
                  </dd>
                </div>
                <div class="flex flex-wrap justify-between gap-2 px-4 py-2.5 sm:px-5"><dt class="text-muted">{{ t('Can be voted for', 'Peuvent être votés') }}</dt><dd class="fig font-semibold">{{ t('{a} of {b}', '{a} sur {b}', { a: eligibleCount, b: employees.length }) }}</dd></div>
              </template>
            </dl>
            <p class="mt-4 flex gap-2 text-body">
              <Icon name="lock" :size="15" class="mt-0.5 shrink-0 text-brand" />{{ t('From the first vote on, the survey is locked: only its closing time can change.', 'Dès le premier vote, le sondage est verrouillé : seule son heure de clôture peut changer.') }}
            </p>
          </div>
        </motion.div>
      </AnimatePresence>

      <!-- footer -->
      <div class="flex items-center justify-between gap-3 border-t border-line bg-subtle px-4 py-3 sm:px-5">
        <button v-if="step > 0" type="button" class="btn-ghost" @click="step--"><Icon name="arrowLeft" :size="15" />{{ t('Previous', 'Précédent') }}</button>
        <span v-else />
        <button v-if="step < LAST" type="button" class="btn-primary" :disabled="!canNext" @click="next">{{ t('Next', 'Suivant') }}<Icon name="arrowRight" :size="15" /></button>
        <ActionButton v-else :disabled="saving" icon="send" @click="save">
          {{ saving ? t('Saving…', 'Enregistrement…') : editing ? t('Save the survey', 'Enregistrer le sondage') : t('Publish the survey', 'Publier le sondage') }}
        </ActionButton>
      </div>
    </section>
  </div>
</template>
