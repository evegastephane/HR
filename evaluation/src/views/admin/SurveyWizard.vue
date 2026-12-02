<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, loadSnapshot, type Snapshot } from '../../lib/api'
import { fmtDate } from '../../lib/status'
import { toast } from '../../lib/toast'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'

const props = defineProps<{ id?: string }>()
const router = useRouter()
const editing = computed(() => !!props.id)

const STEPS = ['Informations', 'Critères', 'Personnes éligibles', 'Récapitulatif'] as const
const step = ref(0)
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

const DEFAULTS: Crit[] = [
  { label: 'Ponctualité', description: 'Arrive à l’heure, respecte les délais.' },
  { label: 'Respect', description: 'Courtois et attentif avec chacun.' },
  { label: 'Esprit d’équipe', description: 'Aide les autres, partage ce qu’il sait.' },
  { label: 'Communication', description: 'S’exprime clairement, écoute.' },
  { label: 'Fiabilité', description: 'On peut compter sur lui ou elle.' },
  { label: 'Initiative', description: 'Propose, agit sans attendre qu’on demande.' },
]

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
    loadError.value = e?.message || 'Erreur réseau.'
    loading.value = false
    return
  }
  const s = snap.value
  if (props.id) {
    const survey = s.surveys.find(x => x.id === props.id)
    if (!survey) { router.replace('/admin/sondages'); return }
    locked.value = s.votes.some(v => v.survey_id === props.id)
    title.value = survey.title
    startsAt.value = toLocal(new Date(survey.starts_at ?? survey.created_at))
    endsAt.value = survey.ends_at ? toLocal(new Date(survey.ends_at)) : ''
    criteria.value = s.criteria.filter(c => c.survey_id === props.id).map(c => ({ label: c.label, description: c.description ?? '' }))
    excluded.value = new Set(s.exclusions.filter(x => x.survey_id === props.id).map(x => x.employee_id))
  } else {
    // start from the last survey's criteria and exclusions, so HR only adjusts
    const prev = s.surveys[0]
    const prevCrit = prev ? s.criteria.filter(c => c.survey_id === prev.id) : []
    criteria.value = prevCrit.length ? prevCrit.map(c => ({ label: c.label, description: c.description ?? '' })) : DEFAULTS.map(c => ({ ...c }))
    if (prev) excluded.value = new Set(s.exclusions.filter(x => x.survey_id === prev.id).map(x => x.employee_id))
    const start = new Date(); start.setSeconds(0, 0)
    const end = new Date(start); end.setDate(end.getDate() + 7); end.setHours(18, 0, 0, 0)
    startsAt.value = toLocal(start)
    endsAt.value = toLocal(end)
  }
  loading.value = false
}
onMounted(init)

// ---------- step 1
const infoError = computed(() => {
  if (!title.value.trim()) return 'Donnez un titre au sondage.'
  if (!startsAt.value) return 'Choisissez une date d’ouverture.'
  if (endsAt.value && new Date(endsAt.value) <= new Date(startsAt.value)) return 'La fermeture doit être après l’ouverture.'
  return ''
})

// ---------- step 2
const newLabel = ref('')
const newDesc = ref('')
function addCrit() {
  if (!newLabel.value.trim()) return
  criteria.value.push({ label: newLabel.value.trim(), description: newDesc.value.trim() })
  newLabel.value = ''; newDesc.value = ''
}
function moveCrit(i: number, d: -1 | 1) {
  const j = i + d
  if (j < 0 || j >= criteria.value.length) return
  const l = criteria.value
  ;[l[i], l[j]] = [l[j], l[i]]
}
const critError = computed(() => criteria.value.some(c => !c.label.trim()) ? 'Chaque critère doit avoir un nom.' : !criteria.value.length ? 'Ajoutez au moins un critère.' : '')

// ---------- step 3
const q = ref('')
const dept = ref('')
const employees = computed(() => (snap.value?.employees ?? []).filter(e => e.active))
const departments = computed(() => [...new Set(employees.value.map(e => e.department).filter(Boolean))].sort() as string[])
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

// ---------- navigation
const canNext = computed(() => [!infoError.value, !critError.value, eligibleCount.value > 0, true][step.value])
function next() {
  if (!canNext.value) return toast([infoError.value, critError.value, 'Au moins une personne doit être éligible.'][step.value], 'bad')
  step.value++
  window.scrollTo({ top: 0 })
}

// ---------- save
async function save() {
  saving.value = true
  try {
    const fields = { title: title.value.trim(), starts_at: toIso(startsAt.value)!, ends_at: toIso(endsAt.value) }
    let id = props.id
    if (id) {
      await api.update('surveys', { id }, fields)
      for (const c of (snap.value!.criteria.filter(c => c.survey_id === id))) await api.remove('criteria', { id: c.id })
      for (const x of (snap.value!.exclusions.filter(x => x.survey_id === id))) await api.remove('survey_exclusions', { survey_id: id, employee_id: x.employee_id })
    } else {
      const [s] = await api.insert('surveys', [{ ...fields, active: true }])
      id = s.id
    }
    await api.insert('criteria', criteria.value.map((c, position) => ({ survey_id: id, label: c.label.trim(), description: c.description.trim() || null, position })))
    const valid = new Set(employees.value.map(e => e.id))
    const ex = [...excluded.value].filter(e => valid.has(e))
    if (ex.length) await api.insert('survey_exclusions', ex.map(employee_id => ({ survey_id: id!, employee_id })))
    toast(editing.value ? 'Sondage mis à jour' : 'Sondage créé')
    router.replace(`/admin/sondages/${id}`)
  } catch (e: any) {
    toast(e?.message || 'Enregistrement impossible.', 'bad')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl">
    <RouterLink :to="editing ? `/admin/sondages/${id}` : '/admin/sondages'" class="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
      <Icon name="arrowLeft" :size="16" />{{ editing ? 'Retour au sondage' : 'Tous les sondages' }}
    </RouterLink>
    <h1 class="h-page mt-3">{{ editing ? 'Modifier le sondage' : 'Nouveau sondage' }}</h1>

    <!-- stepper -->
    <ol class="mt-6 grid grid-cols-4 gap-2" aria-label="Étapes">
      <li v-for="(label, i) in STEPS" :key="label">
        <button type="button" :disabled="i > step" @click="step = i"
                class="w-full text-left disabled:cursor-default" :aria-current="i === step ? 'step' : undefined">
          <span class="block h-1.5 rounded-full transition-colors duration-500" :class="i <= step ? 'bg-navy' : 'bg-line'" />
          <span class="mt-2 hidden text-xs font-semibold sm:block" :class="i === step ? 'text-ink' : 'text-muted'">{{ i + 1 }}. {{ label }}</span>
        </button>
      </li>
    </ol>
    <p class="mt-2 text-sm font-semibold sm:hidden">{{ step + 1 }}/4 · {{ STEPS[step] }}</p>

    <StateError v-if="loadError" class="mt-6" :message="loadError" @retry="init" />
    <div v-else-if="loading" class="mt-6 h-64 animate-pulse rounded-xl bg-line/60" />

    <div v-else-if="locked" class="panel mt-6 p-6">
      <p class="flex gap-2.5 font-semibold"><Icon name="key" class="text-navy" />Ce sondage a déjà reçu des votes.</p>
      <p class="mt-1 text-sm text-muted">Il ne peut plus être modifié, seulement clôturé.</p>
      <RouterLink :to="`/admin/sondages/${id}`" class="btn-dark mt-4">Retour au sondage</RouterLink>
    </div>

    <!-- form card, Forms-style: a coloured band on top -->
    <section v-else class="panel mt-6 overflow-hidden">

      <!-- 1. info -->
      <div v-if="step === 0" class="space-y-5 p-6 sm:p-8">
        <div>
          <h2 class="text-lg font-semibold tracking-[-0.01em]">Informations</h2>
          <p class="mt-1 text-sm text-muted">Le titre est affiché aux employés. Le vote est possible uniquement entre ces deux dates.</p>
        </div>
        <label class="block text-[0.8125rem] font-medium">Titre
          <input v-model="title" class="field mt-1.5 text-base" placeholder="Fintech HR Day 2027" autofocus />
        </label>
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="block text-[0.8125rem] font-medium">Ouverture
            <input v-model="startsAt" type="datetime-local" class="field mt-1.5" />
          </label>
          <label class="block text-[0.8125rem] font-medium">Fermeture <span class="font-normal text-muted">(facultatif)</span>
            <input v-model="endsAt" type="datetime-local" class="field mt-1.5" :min="startsAt" />
          </label>
        </div>
        <p v-if="title && infoError" class="text-sm text-bad">{{ infoError }}</p>
      </div>

      <!-- 2. criteria -->
      <div v-else-if="step === 1" class="p-6 sm:p-8">
        <h2 class="text-lg font-semibold tracking-[-0.01em]">Critères</h2>
        <p class="mt-1 text-sm text-muted">Chaque critère est noté de 1 à 5, un écran par critère, dans cet ordre. 5 ou 6 critères, c’est idéal.</p>

        <ol class="mt-5 space-y-2.5">
          <li v-for="(c, i) in criteria" :key="i" class="flex items-start gap-3 rounded-xl border border-line p-3 focus-within:border-navy/40">
            <span class="num mt-1.5 grid size-6 shrink-0 place-items-center rounded-md bg-wash text-xs font-semibold text-navy">{{ i + 1 }}</span>
            <div class="min-w-0 flex-1 space-y-1.5">
              <input v-model="c.label" class="w-full rounded-lg border border-transparent px-2 py-1.5 font-semibold hover:border-line focus:border-navy focus:outline-none" :aria-label="`Nom du critère ${i + 1}`" placeholder="Nom du critère" />
              <input v-model="c.description" class="w-full rounded-lg border border-transparent px-2 py-1 text-sm text-muted hover:border-line focus:border-navy focus:outline-none" :aria-label="`Explication du critère ${i + 1}`" placeholder="Explication courte (facultatif)" />
            </div>
            <div class="flex shrink-0 items-center">
              <button type="button" class="rounded-lg p-1.5 text-muted hover:bg-paper hover:text-ink disabled:opacity-30" :disabled="i === 0" aria-label="Monter" @click="moveCrit(i, -1)"><Icon name="up" :size="17" /></button>
              <button type="button" class="rounded-lg p-1.5 text-muted hover:bg-paper hover:text-ink disabled:opacity-30" :disabled="i === criteria.length - 1" aria-label="Descendre" @click="moveCrit(i, 1)"><Icon name="down" :size="17" /></button>
              <button type="button" class="rounded-lg p-1.5 text-muted hover:bg-bad/10 hover:text-bad" :aria-label="`Supprimer ${c.label}`" @click="criteria.splice(i, 1)"><Icon name="trash" :size="17" /></button>
            </div>
          </li>
        </ol>

        <form class="mt-4 grid gap-2 rounded-xl bg-paper p-3 sm:grid-cols-[1fr_1.4fr_auto]" @submit.prevent="addCrit">
          <input v-model="newLabel" class="field" placeholder="Nouveau critère (ex. Créativité)" aria-label="Nom du nouveau critère" />
          <input v-model="newDesc" class="field" placeholder="Explication (facultatif)" aria-label="Explication du nouveau critère" />
          <button class="btn-dark" :disabled="!newLabel.trim()"><Icon name="plus" :size="16" />Ajouter</button>
        </form>
      </div>

      <!-- 3. eligible people -->
      <div v-else-if="step === 2" class="p-6 sm:p-8">
        <h2 class="text-lg font-semibold tracking-[-0.01em]">Personnes éligibles</h2>
        <p class="mt-1 text-sm text-muted">
          Qui peut être <strong>nommé</strong>&nbsp;? Décochez les temporaires, stagiaires ou toute personne à écarter. Tout le monde peut quand même voter.
        </p>
        <p class="num mt-3 text-sm font-semibold">{{ eligibleCount }} éligible{{ eligibleCount > 1 ? 's' : '' }} sur {{ employees.length }}</p>

        <div class="mt-3 flex flex-wrap gap-2">
          <div class="relative min-w-48 flex-1">
            <Icon name="search" :size="18" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input v-model="q" type="search" class="field pl-10" placeholder="Rechercher" aria-label="Rechercher un employé" />
          </div>
          <select v-model="dept" class="field w-auto" aria-label="Service">
            <option value="">Tous les services</option>
            <option v-for="d in departments" :key="d" :value="d">{{ d }}</option>
          </select>
          <button type="button" class="btn-quiet" @click="setAll(true)">Tout cocher</button>
          <button type="button" class="btn-quiet" @click="setAll(false)">Tout décocher</button>
        </div>

        <ul class="mt-3 grid max-h-[28rem] gap-x-4 overflow-y-auto rounded-xl border border-line p-1 sm:grid-cols-2">
          <li v-for="e in filtered" :key="e.id">
            <label class="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-paper">
              <input type="checkbox" class="size-4.5 shrink-0 accent-[#00466b]" :checked="!excluded.has(e.id)"
                     @change="toggle(e.id, ($event.target as HTMLInputElement).checked)" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-semibold" :class="excluded.has(e.id) && 'text-muted line-through decoration-muted/50'">{{ e.name }}</span>
                <span class="block truncate text-xs text-muted">{{ e.department ?? 'Sans service' }}</span>
              </span>
              <span v-if="excluded.has(e.id)" class="shrink-0 rounded-full bg-line px-2 py-0.5 text-xs font-semibold text-muted">Non éligible</span>
            </label>
          </li>
          <li v-if="!filtered.length" class="col-span-full px-3 py-6 text-center text-sm text-muted">
            {{ employees.length ? 'Aucun employé ne correspond.' : 'Aucun employé. Ajoutez-les d’abord dans la page Employés.' }}
          </li>
        </ul>
      </div>

      <!-- 4. recap -->
      <div v-else class="p-6 sm:p-8">
        <h2 class="text-lg font-semibold tracking-[-0.01em]">Récapitulatif</h2>
        <dl class="mt-5 divide-y divide-line rounded-xl border border-line text-sm">
          <div class="flex flex-wrap justify-between gap-2 p-4"><dt class="text-muted">Titre</dt><dd class="font-bold">{{ title }}</dd></div>
          <div class="flex flex-wrap justify-between gap-2 p-4"><dt class="text-muted">Ouverture</dt><dd class="font-semibold">{{ fmtDate(toIso(startsAt)) }}</dd></div>
          <div class="flex flex-wrap justify-between gap-2 p-4"><dt class="text-muted">Fermeture</dt><dd class="font-semibold">{{ endsAt ? fmtDate(toIso(endsAt)) : 'Aucune (clôture manuelle)' }}</dd></div>
          <div class="p-4">
            <dt class="text-muted">Critères ({{ criteria.length }})</dt>
            <dd class="mt-2 flex flex-wrap gap-1.5">
              <span v-for="c in criteria" :key="c.label" class="rounded-full bg-paper px-3 py-1 font-semibold">{{ c.label }}</span>
            </dd>
          </div>
          <div class="flex flex-wrap justify-between gap-2 p-4"><dt class="text-muted">Personnes éligibles</dt><dd class="num font-semibold">{{ eligibleCount }} sur {{ employees.length }}</dd></div>
        </dl>
        <p class="mt-4 flex gap-2.5 rounded-xl bg-momo/20 px-3.5 py-3 text-sm">
          <Icon name="alert" :size="18" class="mt-0.5 shrink-0" />Dès le premier vote, le sondage ne pourra plus être modifié, seulement clôturé.
        </p>
      </div>

      <!-- footer -->
      <div class="flex items-center justify-between gap-3 border-t border-line bg-paper/50 px-6 py-4 sm:px-8">
        <button v-if="step > 0" type="button" class="btn-quiet" @click="step--"><Icon name="arrowLeft" :size="16" />Précédent</button>
        <span v-else />
        <button v-if="step < 3" type="button" class="btn-primary" :disabled="!canNext" @click="next">Suivant<Icon name="arrowRight" :size="16" /></button>
        <button v-else type="button" class="btn-primary" :disabled="saving" @click="save">
          {{ saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Créer le sondage' }}<Icon v-if="!saving" name="check" :size="16" />
        </button>
      </div>
    </section>
  </div>
</template>
