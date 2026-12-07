<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { downloadCsv, pts, ranking } from '../../lib/api'
import { annualResults, isAnnual, rankAt } from '../../lib/annual'
import { surveyStatus } from '../../lib/status'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import AnnualResults from '../../components/staff/AnnualResults.vue'
import Avatar from '../../components/staff/Avatar.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import SignTile from '../../components/staff/SignTile.vue'
import StatusPill from '../../components/staff/StatusPill.vue'
import { locale, pl, t } from '../../lib/i18n'

const { data, loading, error, reload } = useSnapshot()
const surveyId = ref('')
const criterionId = ref('')
watch(() => data.value.surveys, s => {
  if (!surveyId.value && s.length) surveyId.value = (s.find(x => surveyStatus(x) === 'open') ?? s[0]).id
}, { immediate: true })
watch(surveyId, () => (criterionId.value = ''))

const survey = computed(() => data.value.surveys.find(s => s.id === surveyId.value) ?? null)
const criteria = computed(() => data.value.criteria.filter(c => c.survey_id === surveyId.value))
const rows = computed(() => ranking(data.value, surveyId.value || null, criterionId.value || null))
const podium = computed(() => rows.value.slice(0, 3))
const lead = computed(() => Math.max(rows.value[0]?.points ?? 0, 1))
const voters = computed(() => data.value.votes.filter(v => v.survey_id === surveyId.value).length)
// annual survey: a ranking per award category instead of one table
const annual = computed(() => isAnnual(survey.value))
const results = computed(() => (annual.value ? annualResults(data.value, surveyId.value) : []))
const canExport = computed(() => (annual.value ? results.value.some(r => r.rows.length) : rows.value.length > 0))

function exportCsv() {
  if (annual.value) {
    downloadCsv(t('annual-results.csv', 'resultats-annuels.csv'), [
      [t('Category', 'Catégorie'), t('Rank', 'Rang'), t('Nominee', 'Nommé'), t('Department', 'Département'), 'Votes'],
      ...results.value.flatMap(r => r.rows.map((x, i) => [r.category.label, x.votes ? rankAt(r.rows, i) : '', x.label,
        r.pick === 'department' ? x.label : (x.sub ?? ''), x.votes])),
    ])
    return
  }
  const crit = criteria.value
  downloadCsv(t('ranking.csv', 'classement.csv'), [
    [t('Rank', 'Rang'), t('Name', 'Nom'), 'Email', t('Department', 'Département'), 'Points', 'Votes', ...crit.map(c => c.label)],
    ...rows.value.map((r, i) => [i + 1, r.employee.name, r.employee.email, r.employee.department ?? '', r.points, r.votes,
      ...crit.map(c => r.byCriterion[c.id] ?? 0)]),
  ])
}
</script>

<template>
  <div>
    <PageHeader :title="t('Ranking', 'Classement')" icon="trophy"
                :description="annual
                  ? t('One choice per category, 1 vote = 1 point. Nominees with the same votes share the place.', 'Un choix par catégorie, 1 vote = 1 point. Les nommés à égalité de votes partagent la place.')
                  : t('Total points received. On a tie, the number of voters decides.', 'Cumul des points reçus. En cas d’égalité, le nombre de votants départage.')">
      <template v-if="survey" #badge><StatusPill :status="surveyStatus(survey)" /></template>
      <select v-model="surveyId" class="field w-auto max-w-[14rem]" :aria-label="t('Survey', 'Sondage')">
        <option v-for="s in data.surveys" :key="s.id" :value="s.id">{{ s.title }}</option>
      </select>
      <select v-if="!annual" v-model="criterionId" class="field w-auto max-w-[12rem]" :aria-label="t('Criterion', 'Critère')">
        <option value="">{{ t('All criteria', 'Tous les critères') }}</option>
        <option v-for="c in criteria" :key="c.id" :value="c.id">{{ c.label }}</option>
      </select>
      <button type="button" class="btn-quiet" :disabled="!canExport" @click="exportCsv"><Icon name="download" :size="15" />{{ t('Export', 'Exporter') }}</button>
    </PageHeader>

    <StateError v-if="error" class="mt-5" :message="error" @retry="reload" />
    <div v-else-if="loading" class="mt-5 space-y-4" aria-busy="true"><div class="skel h-[86px]" /><div class="skel h-80" /></div>

    <template v-else-if="annual">
      <div v-if="!results.length" class="panel mt-5 flex flex-col items-center gap-2 px-6 py-14 text-center">
        <SignTile icon="trophy" tone="soft" size="md" />
        <p class="h-sec mt-1">{{ t('No category yet', 'Pas encore de catégorie') }}</p>
        <p class="max-w-[46ch] text-body text-muted">{{ t('Add award categories and nominees to this survey to see who leads each one.', 'Ajoutez des catégories de prix et des nommés à ce sondage pour voir qui mène dans chacune.') }}</p>
      </div>
      <template v-else>
        <p class="mt-5 text-body text-muted">{{ t('{n} ballot{s} cast. A nominee with no vote yet has no place.', '{n} bulletin{s} déposé{s}. Un nommé sans vote n’a pas encore de place.', { n: voters, s: pl(voters) }) }}</p>
        <AnnualResults class="mt-3" :results="results" />
      </template>
    </template>

    <div v-else-if="!rows.length" class="panel mt-5 flex flex-col items-center gap-2 px-6 py-14 text-center">
      <SignTile icon="trophy" tone="soft" size="md" />
      <p class="h-sec mt-1">{{ data.surveys.length ? t('No votes yet', 'Pas encore de vote') : t('No survey yet', 'Aucun sondage pour l’instant') }}</p>
      <p class="max-w-[46ch] text-body text-muted">{{ t('The ranking fills in as votes arrive: every score adds points to the person rated.', 'Le classement se remplit à mesure que les votes arrivent : chaque note ajoute des points à la personne évaluée.') }}</p>
    </div>

    <template v-else>
      <!-- the podium, read like a departure board -->
      <ol class="mt-5 hidden flex-wrap sm:flex gap-px overflow-hidden rounded-lg border border-line bg-line" :aria-label="t('Top three', 'Trois premiers')">
        <li v-for="(r, i) in podium" :key="r.employee.id" class="min-w-0 grow basis-60 bg-white">
          <RouterLink :to="`/admin/employes/${r.employee.id}`" class="flex h-full items-center gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-subtle">
            <span class="fig grid size-7 shrink-0 place-items-center rounded-[5px] text-body font-bold"
                  :class="i === 0 ? 'bg-momo text-brand-deep' : 'bg-brand-soft text-brand'">{{ i + 1 }}</span>
            <Avatar :name="r.employee.name" size="md" />
            <span class="min-w-0 flex-1 leading-tight">
              <span class="block truncate font-semibold">{{ r.employee.name }}</span>
              <span class="block truncate text-meta text-muted">{{ r.employee.department ?? '—' }} · {{ r.votes }} vote{{ pl(r.votes) }}</span>
            </span>
            <span class="fig shrink-0 text-title font-semibold">{{ r.points.toLocaleString(locale()) }}<span class="text-meta font-medium text-muted">&nbsp;pts</span></span>
          </RouterLink>
        </li>
      </ol>

      <section class="panel mt-5 overflow-hidden sm:mt-4">
        <div class="panel-head">
          <h2 class="h-sec">{{ t('Everyone rated', 'Toutes les personnes évaluées') }} <span class="fig ml-1 font-medium text-muted">{{ rows.length }}</span></h2>
          <span class="text-meta text-muted">{{ t('{n} vote{s} counted', '{n} vote{s} compté{s}', { n: voters, s: pl(voters) }) }}</span>
        </div>
        <div class="overflow-x-auto">
          <table class="table-x">
            <thead>
              <tr>
                <th class="w-12 sm:w-16">{{ t('Rank', 'Rang') }}</th>
                <th>{{ t('Name', 'Nom') }}</th>
                <th v-for="c in criterionId ? [] : criteria" :key="c.id" class="hidden max-w-[8rem] truncate text-right xl:table-cell" :title="c.label">{{ c.label }}</th>
                <th class="hidden text-right sm:table-cell">Votes</th>
                <th class="text-right sm:w-44">{{ criterionId ? criteria.find(c => c.id === criterionId)?.label : 'Points' }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(r, i) in rows" :key="r.employee.id" class="hover:bg-subtle">
                <td>
                  <span class="fig grid size-6 place-items-center rounded-[4px] text-meta font-semibold"
                        :class="i === 0 ? 'bg-momo text-brand-deep' : 'bg-brand-soft text-brand'">{{ i + 1 }}</span>
                </td>
                <td>
                  <RouterLink :to="`/admin/employes/${r.employee.id}`" class="group/name flex min-w-0 items-center gap-2.5">
                    <Avatar :name="r.employee.name" size="sm" />
                    <span class="min-w-0 leading-tight">
                      <span class="block truncate font-semibold group-hover/name:text-brand group-hover/name:underline">{{ r.employee.name }}</span>
                      <span class="block truncate text-meta text-muted">{{ r.employee.department ?? '—' }}</span>
                    </span>
                  </RouterLink>
                </td>
                <td v-for="c in criterionId ? [] : criteria" :key="c.id" class="fig hidden text-right text-muted xl:table-cell">{{ r.byCriterion[c.id] ?? '—' }}</td>
                <td class="fig hidden text-right text-muted sm:table-cell">{{ r.votes }}</td>
                <td>
                  <div class="flex items-center justify-end gap-3">
                    <span class="hidden h-1 w-20 overflow-hidden rounded-full bg-brand-soft sm:block" aria-hidden="true">
                      <span class="block h-full rounded-full bg-brand" :style="{ width: (r.points / lead) * 100 + '%' }" />
                    </span>
                    <span class="fig w-16 text-right font-semibold">{{ pts(r.points) }}</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
