<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, pts, ranking, voteLink } from '../../lib/api'
import { annualResults, isAnnual } from '../../lib/annual'
import { photoBusy, photoOf, pickPhoto, removePhoto, usePhotos } from '../../lib/photo'
import { fmtDate, surveyStatus } from '../../lib/status'
import { attempt, toast } from '../../lib/toast'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import ActionButton from '../../components/staff/ActionButton.vue'
import AnnualResults from '../../components/staff/AnnualResults.vue'
import Avatar from '../../components/staff/Avatar.vue'
import ConfirmAction from '../../components/staff/ConfirmAction.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import StatStrip, { type Stat } from '../../components/staff/StatStrip.vue'
import StatusPill from '../../components/staff/StatusPill.vue'
import { pl, t } from '../../lib/i18n'

const props = defineProps<{ id: string }>()
const router = useRouter()
const { data, loading, error, reload } = useSnapshot()

const survey = computed(() => data.value.surveys.find(s => s.id === props.id))
const status = computed(() => (survey.value ? surveyStatus(survey.value) : 'closed'))
const votes = computed(() => data.value.votes.filter(v => v.survey_id === props.id))
const locked = computed(() => votes.value.length > 0)
const criteria = computed(() => data.value.criteria.filter(c => c.survey_id === props.id))
const excludedIds = computed(() => new Set(data.value.exclusions.filter(x => x.survey_id === props.id).map(x => x.employee_id)))
const actives = computed(() => data.value.employees.filter(e => e.active))
const eligible = computed(() => actives.value.filter(e => !excludedIds.value.has(e.id)).length)
const notEligible = computed(() => data.value.employees.filter(e => excludedIds.value.has(e.id)))
const top = computed(() => ranking(data.value, props.id).slice(0, 5))
const pct = computed(() => (actives.value.length ? Math.round((votes.value.length / actives.value.length) * 100) : 0))
// annual survey: award categories and their nominees instead of scored criteria
const annual = computed(() => isAnnual(survey.value))
const results = computed(() => (annual.value ? annualResults(data.value, props.id) : []))
const nominated = computed(() => results.value.reduce((a, r) => a + r.rows.length, 0))
// every nominated person once, with their categories, to give them a photo (still possible once votes are in)
const people = computed(() => {
  const cats = new Map<string, { id: string; name: string; cats: string[] }>()
  for (const r of results.value) {
    if (r.pick !== 'person') continue
    for (const row of r.rows) {
      if (!row.employeeId) continue
      const p = cats.get(row.employeeId) ?? { id: row.employeeId, name: row.label, cats: [] }
      p.cats.push(r.category.label)
      cats.set(row.employeeId, p)
    }
  }
  return [...cats.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
})
usePhotos(() => people.value.map(p => p.id))
const withPhoto = computed(() => people.value.filter(p => photoOf(p.id)).length)

const stats = computed<Stat[]>(() => {
  const s = survey.value!
  return [
    { label: t('Opens', 'Ouverture'), value: fmtDate(s.starts_at ?? s.created_at) },
    { label: t('Closes', 'Clôture'), value: s.closed_at ? fmtDate(s.closed_at) : s.ends_at ? fmtDate(s.ends_at) : t('No date', 'Aucune date'),
      hint: s.closed_at ? t('ended by hand', 'terminé à la main') : undefined },
    { label: t('Voted', 'Ont voté'), value: votes.value.length, unit: t('of {b}', 'sur {b}', { b: actives.value.length }), hint: `${pct.value} %` },
    annual.value
      ? { label: t('Categories', 'Catégories'), value: results.value.length, hint: t('{n} nomination{s}', '{n} nomination{s}', { n: nominated.value, s: pl(nominated.value) }) }
      : { label: t('Eligible', 'Éligibles'), value: eligible.value, hint: t('{n} left out', '{n} écartée{s}', { n: notEligible.value.length, s: pl(notEligible.value.length) }) },
  ]
})

// once published, only the closing time can still change
const toLocal = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
const editEnd = ref(false)
const endDraft = ref('')
function startEditEnd() {
  const s = survey.value!
  endDraft.value = s.ends_at ? toLocal(s.ends_at) : ''
  editEnd.value = true
}
async function saveEnd() {
  const s = survey.value!
  if (endDraft.value && new Date(endDraft.value) <= new Date(s.starts_at ?? s.created_at)) {
    return toast(t('The closing time must be after the opening.', 'La clôture doit être après l’ouverture.'), 'bad')
  }
  const ends_at = endDraft.value ? new Date(endDraft.value).toISOString() : null
  if (await attempt(() => api.update('surveys', { id: props.id }, { ends_at }), t('Closing time updated', 'Heure de clôture modifiée'))) {
    editEnd.value = false
    reload()
  }
}

function copy() {
  navigator.clipboard.writeText(voteLink(props.id))
  toast(t('Voting link copied', 'Lien de vote copié'))
}
async function endVote() {
  if (await attempt(() => api.update('surveys', { id: props.id }, { active: false, closed_at: new Date().toISOString() }), t('Vote ended', 'Vote terminé'))) reload()
}
async function reopen() {
  const past = survey.value!.ends_at && new Date(survey.value!.ends_at) <= new Date()
  if (await attempt(() => api.update('surveys', { id: props.id }, { active: true, closed_at: null, ...(past ? { ends_at: null } : {}) }),
    past ? t('Survey reopened, with no end date', 'Sondage rouvert, sans date de fin') : t('Survey reopened', 'Sondage rouvert'))) reload()
}
async function del() {
  if (await attempt(() => api.remove('surveys', { id: props.id }), t('Survey deleted', 'Sondage supprimé'))) router.replace('/admin/sondages')
}
</script>

<template>
  <div>
    <StateError v-if="error" :message="error" @retry="reload" />
    <div v-else-if="loading" class="space-y-4" aria-busy="true"><div class="skel h-12 w-2/3" /><div class="skel h-[74px]" /><div class="skel h-64" /></div>
    <div v-else-if="!survey" class="panel flex flex-col items-start gap-3 p-5">
      <p class="h-sec">{{ t('This survey no longer exists.', 'Ce sondage n’existe plus.') }}</p>
      <RouterLink to="/admin/sondages" class="btn-quiet"><Icon name="arrowLeft" :size="15" />{{ t('All surveys', 'Tous les sondages') }}</RouterLink>
    </div>

    <template v-else>
      <PageHeader :title="survey.title" :back="{ to: '/admin/sondages', label: t('All surveys', 'Tous les sondages') }"
                  :description="annual
                    ? t('Annual survey · created on {d}', 'Sondage annuel · créé le {d}', { d: fmtDate(survey.created_at, false) })
                    : t('Quarterly survey · created on {d}', 'Sondage trimestriel · créé le {d}', { d: fmtDate(survey.created_at, false) })">
        <template #badge>
          <StatusPill :status="status" />
          <span v-if="locked" class="inline-flex items-center gap-1 text-meta font-semibold text-muted"><Icon name="lock" :size="12" />{{ t('Locked', 'Verrouillé') }}</span>
        </template>
        <RouterLink v-if="!locked" :to="`/admin/sondages/${id}/modifier`" class="btn-quiet"><Icon name="edit" :size="15" />{{ t('Edit', 'Modifier') }}</RouterLink>
        <button v-if="status === 'closed'" type="button" class="btn-quiet" @click="reopen"><Icon name="rotate" :size="15" />{{ t('Reopen', 'Rouvrir') }}</button>
        <ConfirmAction :title="t('Delete this survey?', 'Supprimer ce sondage ?')"
                       :text="t('“{s}” and its {n} vote{p} will be deleted. This cannot be undone.', '« {s} » et ses {n} vote{p} seront supprimés. Action irréversible.', { s: survey.title, n: votes.length, p: pl(votes.length) })"
                       :confirm-label="t('Delete', 'Supprimer')" @confirm="del">
          <template #default="{ ask, open }">
            <button type="button" class="btn-danger px-2.5" :aria-expanded="open" :aria-label="t('Delete {s}', 'Supprimer {s}', { s: survey.title })" :title="t('Delete', 'Supprimer')" @click="ask">
              <Icon name="trash" :size="15" />
            </button>
          </template>
        </ConfirmAction>
        <ConfirmAction v-if="status === 'open'" :title="t('End the vote now?', 'Terminer le vote maintenant ?')"
                       :text="t('Nobody will be able to vote any more and the ranking becomes final.', 'Plus personne ne pourra voter et le classement devient définitif.')"
                       :confirm-label="t('End the vote', 'Terminer le vote')" @confirm="endVote">
          <template #default="{ ask, open }">
            <ActionButton :aria-expanded="open" aria-haspopup="dialog" @click="ask">{{ t('End the vote', 'Terminer le vote') }}</ActionButton>
          </template>
        </ConfirmAction>
      </PageHeader>

      <StatStrip class="mt-5" :items="stats" />

      <!-- link and closing time -->
      <section v-if="status !== 'closed'" class="panel mt-4 divide-y divide-line">
        <div class="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
          <label for="vote-link" class="w-36 shrink-0 text-meta font-semibold text-muted">{{ t('Voting link', 'Lien de vote') }}</label>
          <input id="vote-link" :value="voteLink(id)" readonly class="field min-w-0 flex-1 bg-subtle fig text-meta" @focus="($event.target as HTMLInputElement).select()" />
          <button type="button" class="btn-primary" @click="copy"><Icon name="copy" :size="15" />{{ t('Copy link', 'Copier le lien') }}</button>
        </div>
        <form class="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3" @submit.prevent="saveEnd" @keydown.esc="editEnd = false">
          <label for="ends-at" class="w-36 shrink-0 text-meta font-semibold text-muted">{{ t('Closing time', 'Heure de clôture') }}</label>
          <template v-if="editEnd">
            <input id="ends-at" v-model="endDraft" type="datetime-local" class="field min-w-0 flex-1 sm:max-w-xs" />
            <div class="flex gap-2">
              <button class="btn-primary"><Icon name="check" :size="15" />{{ t('Save', 'Enregistrer') }}</button>
              <button type="button" class="btn-ghost" @click="editEnd = false">{{ t('Cancel', 'Annuler') }}</button>
            </div>
          </template>
          <template v-else>
            <span class="min-w-0 flex-1 font-semibold">{{ survey.ends_at ? fmtDate(survey.ends_at) : t('None: ends by hand', 'Aucune : fin manuelle') }}</span>
            <button type="button" class="btn-ghost self-start sm:self-auto" @click="startEditEnd"><Icon name="clock" :size="15" />{{ t('Change', 'Changer') }}</button>
          </template>
        </form>
      </section>

      <!-- annual: each category with its nominees, best first -->
      <template v-if="annual">
        <div class="mt-6 flex items-baseline justify-between gap-3">
          <h2 class="h-sec">{{ status === 'closed' ? t('Winners by category', 'Lauréats par catégorie') : t('Leading by category', 'En tête par catégorie') }}</h2>
          <RouterLink to="/admin/classement" class="link text-body">{{ t('Full results', 'Tous les résultats') }}</RouterLink>
        </div>
        <AnnualResults v-if="results.length" class="mt-3" :results="results" :limit="5" />
        <p v-else class="panel mt-3 px-4 py-10 text-center text-body text-muted">{{ t('This survey has no category yet.', 'Ce sondage n’a pas encore de catégorie.') }}</p>

        <section v-if="people.length" class="panel mt-4 overflow-hidden">
          <div class="panel-head">
            <div class="min-w-0 leading-tight">
              <h2 class="h-sec">{{ t('Nominee photos', 'Photos des nommés') }}</h2>
              <p class="text-meta text-muted">{{ t('Voters see them next to the names. They can be changed at any time.', 'Les votants les voient à côté des noms. Modifiables à tout moment.') }}</p>
            </div>
            <span class="fig shrink-0 text-meta" :class="withPhoto === people.length ? 'font-semibold text-ok' : 'text-muted'">
              {{ t('{a} of {b} with a photo', '{a} sur {b} avec photo', { a: withPhoto, b: people.length }) }}
            </span>
          </div>
          <ul class="grid py-1.5 sm:grid-cols-2">
            <li v-for="p in people" :key="p.id" class="flex items-center gap-3 px-4 py-1.5">
              <button type="button" class="relative shrink-0 rounded-lg" :disabled="photoBusy.has(p.id)"
                      :aria-label="photoOf(p.id) ? t('Change the photo of {n}', 'Changer la photo de {n}', { n: p.name }) : t('Add a photo of {n}', 'Ajouter une photo de {n}', { n: p.name })"
                      @click="pickPhoto(p.id)">
                <Avatar :name="p.name" :photo="photoOf(p.id)" size="xl" />
                <span class="absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-white text-brand shadow-sm ring-1 ring-line"><Icon name="camera" :size="12" /></span>
                <span v-if="photoBusy.has(p.id)" class="absolute inset-0 grid place-items-center rounded-lg bg-white/80">
                  <span class="size-4 animate-spin rounded-full border-2 border-brand/25 border-t-brand" />
                </span>
              </button>
              <span class="min-w-0 flex-1 leading-tight">
                <RouterLink :to="`/admin/employes/${p.id}`" class="block truncate font-semibold hover:text-brand hover:underline">{{ p.name }}</RouterLink>
                <span class="block truncate text-meta text-muted">{{ p.cats.join(' · ') }}</span>
              </span>
              <ConfirmAction v-if="photoOf(p.id)" :title="t('Remove this photo?', 'Retirer cette photo ?')"
                             :text="t('Voters will see the initials of {n} instead.', 'Les votants verront les initiales de {n} à la place.', { n: p.name })"
                             :confirm-label="t('Remove', 'Retirer')" @confirm="removePhoto(p.id)">
                <template #default="{ ask, open }">
                  <button type="button" class="btn-icon hover:bg-bad-soft hover:text-bad" :disabled="photoBusy.has(p.id)" :aria-expanded="open"
                          :aria-label="t('Remove the photo of {n}', 'Retirer la photo de {n}', { n: p.name })" :title="t('Remove the photo', 'Retirer la photo')" @click="ask"><Icon name="trash" :size="16" /></button>
                </template>
              </ConfirmAction>
              <button v-else type="button" class="btn-quiet h-8 shrink-0" :disabled="photoBusy.has(p.id)" @click="pickPhoto(p.id)"><Icon name="camera" :size="15" />{{ t('Add', 'Ajouter') }}</button>
            </li>
          </ul>
        </section>
      </template>

      <div v-else class="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <section class="panel overflow-hidden">
          <div class="panel-head">
            <h2 class="h-sec">{{ t('Criteria', 'Critères') }} <span class="fig ml-1 font-medium text-muted">{{ criteria.length }}</span></h2>
            <span class="text-meta text-muted">{{ t('scored 1 to 5', 'notés de 1 à 5') }}</span>
          </div>
          <ol class="divide-y divide-line">
            <li v-for="(c, i) in criteria" :key="c.id" class="flex gap-3 px-4 py-2.5">
              <span class="fig mt-px grid size-6 shrink-0 place-items-center rounded-[4px] bg-brand-soft text-meta font-semibold text-brand">{{ i + 1 }}</span>
              <span class="min-w-0 leading-snug"><span class="block font-semibold">{{ c.label }}</span><span v-if="c.description" class="block text-meta text-muted">{{ c.description }}</span></span>
            </li>
          </ol>
          <p v-if="notEligible.length" class="border-t border-line bg-subtle px-4 py-2.5 text-meta text-muted">
            <span class="font-semibold text-ink">{{ t('Not eligible:', 'Non éligibles :') }}</span> {{ notEligible.map(e => e.name).join(', ') }}
          </p>
        </section>

        <section class="panel overflow-hidden">
          <div class="panel-head">
            <h2 class="h-sec">{{ status === 'closed' ? t('Final ranking', 'Classement final') : t('Leading', 'En tête') }}</h2>
            <RouterLink to="/admin/classement" class="link text-body">{{ t('See all', 'Voir tout') }}</RouterLink>
          </div>
          <ol v-if="top.length" class="divide-y divide-line">
            <li v-for="(r, i) in top" :key="r.employee.id">
              <RouterLink :to="`/admin/employes/${r.employee.id}`" class="flex items-center gap-3 px-4 py-2 transition-colors duration-150 hover:bg-subtle">
                <span class="fig grid size-6 shrink-0 place-items-center rounded-[4px] text-meta font-semibold" :class="i === 0 ? 'bg-momo text-brand-deep' : 'bg-brand-soft text-brand'">{{ i + 1 }}</span>
                <Avatar :name="r.employee.name" size="sm" />
                <span class="min-w-0 flex-1 truncate font-semibold">{{ r.employee.name }}</span>
                <span class="fig font-semibold">{{ pts(r.points) }}</span>
              </RouterLink>
            </li>
          </ol>
          <p v-else class="px-4 py-10 text-center text-body text-muted">{{ t('No votes yet.', 'Pas encore de vote.') }}</p>
        </section>
      </div>
    </template>
  </div>
</template>
