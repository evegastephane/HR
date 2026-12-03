<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { downloadCsv, pts, ranking } from '../../lib/api'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import Avatar from '../../components/staff/Avatar.vue'
import { locale, pl, t } from '../../lib/i18n'

const { data, loading, error, reload } = useSnapshot()
const surveyId = ref<string>('')
const criterionId = ref<string>('')
watch(() => data.value.surveys, s => { if (!surveyId.value && s.length) surveyId.value = (s.find(x => x.active) ?? s[0]).id })
watch(surveyId, () => (criterionId.value = ''))

const criteria = computed(() => data.value.criteria.filter(c => c.survey_id === surveyId.value))
const rows = computed(() => ranking(data.value, surveyId.value || null, criterionId.value || null))
const podium = computed(() => rows.value.slice(0, 3))

function exportCsv() {
  const crit = criteria.value
  downloadCsv(t('ranking.csv', 'classement.csv'), [
    [t('Rank', 'Rang'), t('Name', 'Nom'), 'Email', t('Department', 'Service'), 'Points', 'Votes', ...crit.map(c => c.label)],
    ...rows.value.map((r, i) => [i + 1, r.employee.name, r.employee.email, r.employee.department ?? '', r.points, r.votes,
      ...crit.map(c => r.byCriterion[c.id] ?? 0)]),
  ])
}
</script>

<template>
  <div>
    <PageHeader :title="t('Ranking', 'Classement')" :description="t('Total points received: every score adds up. People who are not eligible are left out.', 'Cumul des points reçus : chaque note s’ajoute. Les personnes non éligibles n’y figurent pas.')">
      <select v-model="surveyId" class="field w-auto max-w-[16rem]" :aria-label="t('Survey', 'Sondage')">
        <option v-for="s in data.surveys" :key="s.id" :value="s.id">{{ s.title }}</option>
      </select>
      <select v-model="criterionId" class="field w-auto" :aria-label="t('Criterion', 'Critère')">
        <option value="">{{ t('All criteria', 'Tous les critères') }}</option>
        <option v-for="c in criteria" :key="c.id" :value="c.id">{{ c.label }}</option>
      </select>
      <button class="btn-quiet" :disabled="!rows.length" @click="exportCsv"><Icon name="download" :size="15" />{{ t('Export', 'Exporter') }}</button>
    </PageHeader>

    <StateError v-if="error" class="mt-6" :message="error" @retry="reload" />
    <div v-else-if="loading" class="mt-6 h-64 animate-pulse rounded-xl bg-line/60" />
    <p v-else-if="!rows.length" class="panel mt-6 p-8 text-center text-sm text-muted">{{ t('No votes for this survey yet.', 'Aucun vote pour ce sondage pour l’instant.') }}</p>
    <template v-else>
      <!-- top three -->
      <ol class="mt-6 grid gap-4 md:grid-cols-3" :aria-label="t('Top three', 'Trois premiers')">
        <li v-for="(r, i) in podium" :key="r.employee.id">
          <RouterLink :to="`/admin/employes/${r.employee.id}`" class="panel flex h-full items-center gap-4 p-4 transition-colors hover:border-[#c9d0d9] sm:p-5">
            <span class="relative shrink-0">
              <Avatar :name="r.employee.name" size="lg" />
              <span class="num absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full border-2 border-white text-[0.6875rem] font-semibold"
                    :class="i === 0 ? 'bg-momo text-ink' : 'bg-ink text-white'">{{ i + 1 }}</span>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold">{{ r.employee.name }}</span>
              <span class="block truncate text-xs text-muted">{{ r.employee.department ?? '—' }} · {{ r.votes }} vote{{ pl(r.votes) }}</span>
            </span>
            <span class="num text-2xl font-semibold tracking-[-0.02em]">{{ r.points.toLocaleString(locale()) }}<span class="text-sm font-medium text-muted">&nbsp;pts</span></span>
          </RouterLink>
        </li>
      </ol>

      <section class="panel mt-4 overflow-x-auto">
        <table class="table-x">
          <thead>
            <tr>
              <th class="w-16">{{ t('Rank', 'Rang') }}</th><th>{{ t('Name', 'Nom') }}</th>
              <th v-for="c in criterionId ? [] : criteria" :key="c.id" class="hidden text-right xl:table-cell">{{ c.label }}</th>
              <th class="text-right">Votes</th><th class="w-44 text-right">Points</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in rows" :key="r.employee.id" class="transition-colors hover:bg-subtle">
              <td class="num text-muted">{{ i + 1 }}</td>
              <td>
                <RouterLink :to="`/admin/employes/${r.employee.id}`" class="flex items-center gap-2.5 font-medium hover:text-navy">
                  <Avatar :name="r.employee.name" size="sm" /><span class="truncate">{{ r.employee.name }}</span>
                </RouterLink>
              </td>
              <td v-for="c in criterionId ? [] : criteria" :key="c.id" class="num hidden text-right text-muted xl:table-cell">{{ r.byCriterion[c.id] ?? '—' }}</td>
              <td class="num text-right text-muted">{{ r.votes }}</td>
              <td>
                <div class="flex items-center justify-end gap-3">
                  <span class="h-1.5 w-20 overflow-hidden rounded-full bg-line" aria-hidden="true">
                    <span class="block h-full rounded-full" :class="i === 0 ? 'bg-momo' : 'bg-navy'" :style="{ width: (r.points / Math.max(rows[0].points, 1)) * 100 + '%' }" />
                  </span>
                  <span class="num w-16 text-right font-semibold">{{ pts(r.points) }}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>
