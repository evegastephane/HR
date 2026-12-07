<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api, downloadCsv, pts, timeAgo } from '../../lib/api'
import { isAnnual, pickLabel } from '../../lib/annual'
import { surveyStatus } from '../../lib/status'
import { attempt, toast } from '../../lib/toast'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import Avatar from '../../components/staff/Avatar.vue'
import ConfirmAction from '../../components/staff/ConfirmAction.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import Segmented from '../../components/staff/Segmented.vue'
import { locale, pl, t } from '../../lib/i18n'

const { data, loading, error, reload } = useSnapshot()
const surveyId = ref('')
const q = ref('')
watch(() => data.value.surveys, s => {
  if (!surveyId.value && s.length) surveyId.value = (s.find(x => surveyStatus(x) === 'open') ?? s[0]).id
}, { immediate: true })

const people = computed(() => new Map(data.value.employees.map(e => [e.id, e])))
const annual = computed(() => isAnnual(data.value.surveys.find(s => s.id === surveyId.value)))
const categories = computed(() => data.value.criteria.filter(c => c.survey_id === surveyId.value).sort((a, b) => a.position - b.position))
const all = computed(() => data.value.votes.filter(v => v.survey_id === surveyId.value))
const rows = computed(() => {
  const n = q.value.trim().toLowerCase()
  return all.value.map(v => {
    // annual: the choice made in each category, in the survey's order
    const choices = categories.value.filter(c => v.picks?.[c.id] !== undefined).map(c => ({
      category: c.label, label: pickLabel(data.value, c, v.picks![c.id]), employeeId: c.pick === 'department' ? null : v.picks![c.id],
    }))
    return {
      ...v,
      voter: people.value.get(v.voter_employee_id)?.name ?? '—',
      voterEmail: people.value.get(v.voter_employee_id)?.email ?? '',
      target: v.target_employee_id ? people.value.get(v.target_employee_id)?.name ?? '—' : '',
      choices,
      points: data.value.scores.filter(s => s.vote_id === v.id).reduce((a, s) => a + s.stars, 0),
    }
  }).filter(r => !n || `${r.voter} ${r.target} ${r.choices.map(c => c.label).join(' ')}`.toLowerCase().includes(n))
})
const voted = computed(() => new Set(all.value.map(v => v.voter_employee_id)))
const missing = computed(() => data.value.employees.filter(e => e.active && !voted.value.has(e.id)))

type View = 'votes' | 'missing'
const view = ref<View>(useRoute().query.vue === 'manquants' ? 'missing' : 'votes')
const VIEWS = computed(() => [
  { value: 'votes' as View, label: 'Votes', count: voted.value.size },
  { value: 'missing' as View, label: t('Not voted yet', 'Pas encore voté'), count: missing.value.length },
])

async function reset(id: string, voter: string) {
  if (await attempt(() => api.remove('votes', { id }), t('{v}’s vote deleted: they can vote again', 'Vote de {v} supprimé : la personne peut revoter', { v: voter }))) reload()
}
function copyEmails() {
  navigator.clipboard.writeText(missing.value.map(e => e.email).join('; '))
  toast(t('{n} email{s} copied', '{n} email{s} copié{s}', { n: missing.value.length, s: pl(missing.value.length) }))
}
function exportMissing() {
  downloadCsv(t('not-voted-yet.csv', 'pas-encore-vote.csv'), [[t('Name', 'Nom'), 'Email', t('Department', 'Département')], ...missing.value.map(e => [e.name, e.email, e.department ?? ''])])
}
</script>

<template>
  <div>
    <PageHeader title="Votes" icon="vote"
                :description="annual
                  ? t('Who chose whom in each category. Deleting a vote lets the person vote again with the same link.', 'Qui a choisi qui dans chaque catégorie. Supprimer un vote permet à la personne de revoter avec le même lien.')
                  : t('Who voted for whom. Deleting a vote lets the person vote again with the same link.', 'Qui a voté pour qui. Supprimer un vote permet à la personne de revoter avec le même lien.')">
      <select v-model="surveyId" class="field w-auto max-w-[16rem]" :aria-label="t('Survey', 'Sondage')">
        <option v-for="s in data.surveys" :key="s.id" :value="s.id">{{ s.title }}</option>
      </select>
    </PageHeader>

    <section class="panel mt-5 overflow-hidden">
      <div class="panel-head">
        <Segmented id="votes-view" v-model="view" :label="t('View', 'Affichage')" :options="VIEWS" />
        <label v-if="view === 'votes'" class="relative w-full sm:max-w-xs">
          <span class="sr-only">{{ t('Filter votes', 'Filtrer les votes') }}</span>
          <Icon name="search" :size="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input v-model="q" type="search" class="field pl-9" :placeholder="annual ? t('Voter or choice', 'Votant ou choix') : t('Voter or person rated', 'Votant ou personne évaluée')" />
        </label>
        <div v-else-if="missing.length" class="flex gap-1">
          <button type="button" class="btn-quiet h-8 px-2.5" @click="copyEmails"><Icon name="mail" :size="15" />{{ t('Copy emails', 'Copier les emails') }}</button>
          <button type="button" class="btn-icon" :aria-label="t('Export as CSV', 'Exporter en CSV')" :title="t('Export as CSV', 'Exporter en CSV')" @click="exportMissing"><Icon name="download" :size="16" /></button>
        </div>
      </div>

      <StateError v-if="error" class="m-4" :message="error" @retry="reload" />
      <div v-else-if="loading" class="space-y-2 p-4" aria-busy="true"><div v-for="n in 5" :key="n" class="skel h-9" /></div>

      <ul v-else-if="view === 'missing'" class="grid sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="e in missing" :key="e.id" class="flex items-center gap-3 border-b border-line px-4 py-2.5 sm:border-r">
          <Avatar :name="e.name" size="sm" />
          <span class="min-w-0 leading-tight"><span class="block truncate font-semibold">{{ e.name }}</span><span class="block truncate text-meta text-muted">{{ e.email }}</span></span>
        </li>
        <li v-if="!missing.length" class="col-span-full px-4 py-10 text-center text-muted">{{ t('Everyone has voted.', 'Tout le monde a voté.') }}</li>
      </ul>

      <div v-else class="overflow-x-auto">
        <table class="table-x">
          <thead>
            <tr>
              <th>{{ t('Voter', 'Votant') }}</th>
              <th class="hidden sm:table-cell">{{ annual ? t('Choices', 'Choix') : t('Voted for', 'A voté pour') }}</th>
              <th v-if="!annual" class="text-right">Points</th>
              <th class="hidden text-right sm:table-cell">{{ t('When', 'Quand') }}</th>
              <th class="text-right"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.id" class="hover:bg-subtle">
              <td>
                <span class="flex min-w-0 items-center gap-2.5"><Avatar :name="r.voter" size="sm" />
                  <span class="min-w-0 leading-tight">
                    <span class="block truncate font-semibold">{{ r.voter }}</span>
                    <span class="hidden truncate text-meta text-muted sm:block">{{ r.voterEmail }}</span>
                    <span v-if="r.target_employee_id" class="flex min-w-0 items-center gap-1 text-meta text-muted sm:hidden">
                      <Icon name="arrowRight" :size="12" class="shrink-0" />
                      <RouterLink :to="`/admin/employes/${r.target_employee_id}`" class="truncate font-semibold text-brand-deep hover:underline">{{ r.target }}</RouterLink>
                    </span>
                    <dl v-else class="mt-1 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-2 text-meta sm:hidden">
                      <template v-for="c in r.choices" :key="c.category"><dt class="truncate text-muted">{{ c.category }}</dt><dd class="truncate font-semibold text-brand-deep">{{ c.label }}</dd></template>
                    </dl>
                  </span>
                </span>
              </td>
              <td class="hidden sm:table-cell">
                <RouterLink v-if="r.target_employee_id" :to="`/admin/employes/${r.target_employee_id}`" class="font-semibold text-brand-deep hover:underline">{{ r.target }}</RouterLink>
                <dl v-else class="grid grid-cols-[minmax(0,13rem)_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-meta">
                  <template v-for="c in r.choices" :key="c.category">
                    <dt class="truncate text-muted">{{ c.category }}</dt>
                    <dd class="truncate">
                      <RouterLink v-if="c.employeeId" :to="`/admin/employes/${c.employeeId}`" class="font-semibold text-brand-deep hover:underline">{{ c.label }}</RouterLink>
                      <span v-else class="font-semibold">{{ c.label }}</span>
                    </dd>
                  </template>
                </dl>
              </td>
              <td v-if="!annual" class="fig text-right font-semibold">{{ pts(r.points) }}</td>
              <td class="hidden whitespace-nowrap text-right text-meta text-muted sm:table-cell"><time :datetime="r.created_at" :title="new Date(r.created_at).toLocaleString(locale())">{{ timeAgo(r.created_at) }}</time></td>
              <td class="text-right">
                <ConfirmAction :title="t('Delete {v}’s vote?', 'Supprimer le vote de {v} ?', { v: r.voter })"
                               :text="annual
                                 ? t('Their choices leave the results and they can vote again with the same link.', 'Ses choix sortent des résultats et la personne peut revoter avec le même lien.')
                                 : t('Their scores leave the ranking and they can vote again with the same link.', 'Ses notes sortent du classement et la personne peut revoter avec le même lien.')"
                               :confirm-label="t('Delete the vote', 'Supprimer le vote')" @confirm="reset(r.id, r.voter)">
                  <template #default="{ ask, open }">
                    <button type="button" class="btn-danger h-8 px-2" :aria-expanded="open"
                            :aria-label="t('Delete {v}’s vote so they can vote again', 'Supprimer le vote de {v} pour qu’il revote', { v: r.voter })" @click="ask">
                      <Icon name="rotate" :size="14" /><span class="hidden sm:inline">{{ t('Delete vote', 'Supprimer le vote') }}</span>
                    </button>
                  </template>
                </ConfirmAction>
              </td>
            </tr>
            <tr v-if="!rows.length"><td :colspan="annual ? 4 : 5" class="py-10 text-center text-muted">{{ q ? t('No vote matches.', 'Aucun vote ne correspond.') : t('No votes for this survey yet.', 'Aucun vote pour ce sondage.') }}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
