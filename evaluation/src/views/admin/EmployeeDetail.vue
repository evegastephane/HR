<script setup lang="ts">
import { computed } from 'vue'
import { pts, ranking, timeAgo } from '../../lib/api'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import Avatar from '../../components/staff/Avatar.vue'

const props = defineProps<{ id: string }>()
const { data, loading, error, reload } = useSnapshot()

const employee = computed(() => data.value.employees.find(e => e.id === props.id))
const names = computed(() => new Map(data.value.employees.map(e => [e.id, e.name])))

// one block per survey the employee was rated in
const blocks = computed(() => data.value.surveys.map(s => {
  const r = ranking(data.value, s.id)
  const idx = r.findIndex(x => x.employee.id === props.id)
  if (idx < 0) return null
  const votes = data.value.votes.filter(v => v.survey_id === s.id && v.target_employee_id === props.id)
  return {
    survey: s, rank: idx + 1, of: r.length, stats: r[idx],
    criteria: data.value.criteria.filter(c => c.survey_id === s.id),
    votes: votes.map(v => ({ ...v, scores: new Map(data.value.scores.filter(x => x.vote_id === v.id).map(x => [x.criterion_id, x.stars])) })),
  }
}).filter(b => b !== null))

const given = computed(() => data.value.votes.filter(v => v.voter_employee_id === props.id))
</script>

<template>
  <div>
    <RouterLink to="/admin/employes" class="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-muted hover:text-ink"><Icon name="arrowLeft" :size="15" />Employés</RouterLink>
    <StateError v-if="error" class="mt-6" :message="error" @retry="reload" />
    <div v-else-if="loading" class="mt-6 h-40 animate-pulse rounded-xl bg-line/60" />
    <p v-else-if="!employee" class="mt-6 text-muted">Cet employé n’existe plus.</p>
    <template v-else>
      <div class="mt-3 flex flex-wrap items-center gap-4">
        <Avatar :name="employee.name" size="lg" />
        <div>
          <h1 class="h-page">{{ employee.name }}</h1>
          <p class="mt-0.5 text-sm text-muted">{{ employee.email }}<template v-if="employee.department"> · {{ employee.department }}</template></p>
        </div>
      </div>

      <p v-if="!blocks.length" class="panel mt-6 p-8 text-center text-sm text-muted">Pas encore évalué.</p>

      <section v-for="b in blocks" :key="b.survey.id" class="panel mt-6 overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-4 border-b border-line p-5">
          <div>
            <h2 class="h-sec">{{ b.survey.title }}</h2>
            <p class="num text-sm text-muted">{{ b.stats.votes }} vote{{ b.stats.votes > 1 ? 's' : '' }} reçu{{ b.stats.votes > 1 ? 's' : '' }} · {{ b.rank }}<sup>{{ b.rank === 1 ? 'er' : 'e' }}</sup> sur {{ b.of }}</p>
          </div>
          <div class="flex items-center gap-3">
            <span class="num text-[1.75rem] font-semibold tracking-[-0.02em]">{{ b.stats.points.toLocaleString('fr-FR') }}<span class="text-base font-medium text-muted">&nbsp;pts</span></span>
          </div>
        </div>
        <!-- per-criterion averages -->
        <ul class="grid gap-x-8 gap-y-3 p-5 sm:grid-cols-2">
          <li v-for="c in b.criteria" :key="c.id" class="text-sm">
            <div class="flex justify-between"><span class="font-medium">{{ c.label }}</span><span class="num font-semibold">{{ b.stats.byCriterion[c.id] ? pts(b.stats.byCriterion[c.id]) : '—' }}</span></div>
            <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-line">
              <div class="h-full rounded-full bg-navy" :style="{ width: ((b.stats.byCriterion[c.id] ?? 0) / Math.max(...Object.values(b.stats.byCriterion), 1)) * 100 + '%' }" />
            </div>
          </li>
        </ul>
        <!-- every vote -->
        <details class="group border-t border-line">
          <summary class="flex cursor-pointer items-center gap-2 px-5 py-3 text-sm font-medium text-navy hover:bg-subtle">
            <Icon name="chevron" :size="16" class="transition-transform duration-200 group-open:rotate-90" />Détail des {{ b.votes.length }} votes
          </summary>
          <div class="overflow-x-auto">
            <table class="table-x">
              <thead><tr><th>Votant</th><th v-for="c in b.criteria" :key="c.id" class="text-center">{{ c.label }}</th><th class="text-right">Date</th></tr></thead>
              <tbody>
                <tr v-for="v in b.votes" :key="v.id">
                  <td class="font-medium">{{ names.get(v.voter_employee_id) ?? '—' }}</td>
                  <td v-for="c in b.criteria" :key="c.id" class="num text-center">{{ v.scores.get(c.id) ?? '—' }}</td>
                  <td class="text-right text-xs text-muted">{{ timeAgo(v.created_at) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <p class="mt-6 text-sm text-muted">A voté {{ given.length }} fois<template v-if="given.length"> : {{ given.map(v => names.get(v.target_employee_id)).join(', ') }}</template>.</p>
    </template>
  </div>
</template>
