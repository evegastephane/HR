<script setup lang="ts">
import { computed } from 'vue'
import { pts, ranking, timeAgo } from '../../lib/api'
import { annualResults, isAnnual, rankAt, votesLabel } from '../../lib/annual'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import SignTile from '../../components/staff/SignTile.vue'
import StatusPill from '../../components/staff/StatusPill.vue'
import { surveyStatus } from '../../lib/status'
import { locale, pl, t } from '../../lib/i18n'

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

// annual surveys: the categories the employee was nominated in, with their place
const awards = computed(() => data.value.surveys.filter(isAnnual).map(s => {
  const cats = annualResults(data.value, s.id).filter(r => r.pick === 'person').flatMap(r => {
    const i = r.rows.findIndex(x => x.value === props.id)
    if (i < 0) return []
    const votes = r.rows[i].votes
    return [{ id: r.category.id, label: r.category.label, votes, rank: votes ? rankAt(r.rows, i) : null, of: r.rows.length }]
  })
  return cats.length ? { survey: s, cats } : null
}).filter(b => b !== null))

const given = computed(() => data.value.votes.filter(v => v.voter_employee_id === props.id))
const surveyTitle = computed(() => new Map(data.value.surveys.map(s => [s.id, s.title])))
const best = (b: { stats: { byCriterion: Record<string, number> } }) => Math.max(...Object.values(b.stats.byCriterion), 1)
const rankLabel = (r: number, of: number) => t('rank {r} of {o}', '{r}{e} sur {o}', { r, o: of, e: r === 1 ? 'er' : 'e' })
</script>

<template>
  <div>
    <StateError v-if="error" :message="error" @retry="reload" />
    <div v-else-if="loading" class="space-y-4" aria-busy="true"><div class="skel h-12 w-1/2" /><div class="skel h-72" /></div>
    <div v-else-if="!employee" class="panel flex flex-col items-start gap-3 p-5">
      <p class="h-sec">{{ t('This employee no longer exists.', 'Cet employé n’existe plus.') }}</p>
      <RouterLink to="/admin/employes" class="btn-quiet"><Icon name="arrowLeft" :size="15" />{{ t('Employees', 'Employés') }}</RouterLink>
    </div>

    <template v-else>
      <PageHeader :title="employee.name" :back="{ to: '/admin/employes', label: t('Employees', 'Employés') }">
        <template #badge>
          <span v-if="!employee.active" class="pill bg-subtle text-muted ring-1 ring-line">{{ t('Cannot vote', 'Ne vote pas') }}</span>
        </template>
        <template #description>{{ employee.email }}<template v-if="employee.department"> · {{ employee.department }}</template></template>
      </PageHeader>

      <div v-if="!blocks.length && !awards.length" class="panel mt-5 flex flex-col items-center gap-2 px-6 py-12 text-center">
        <SignTile icon="trophy" tone="soft" size="md" />
        <p class="h-sec mt-1">{{ t('Not rated yet', 'Pas encore évalué') }}</p>
        <p class="text-body text-muted">{{ t('Points appear here once a colleague votes for {n}.', 'Les points apparaissent ici dès qu’un collègue vote pour {n}.', { n: employee.name }) }}</p>
      </div>

      <section v-for="b in blocks" :key="b.survey.id" class="panel mt-5 overflow-hidden">
        <div class="panel-head">
          <div class="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <RouterLink :to="`/admin/sondages/${b.survey.id}`" class="h-sec truncate hover:text-brand hover:underline">{{ b.survey.title }}</RouterLink>
            <StatusPill :status="surveyStatus(b.survey)" />
          </div>
          <span class="fig text-meta font-semibold" :class="b.rank === 1 ? 'rounded-[4px] bg-momo px-1.5 py-0.5 text-brand-deep' : 'text-muted'">{{ rankLabel(b.rank, b.of) }}</span>
        </div>

        <div class="grid gap-px bg-line sm:grid-cols-[13rem_1fr]">
          <!-- the total -->
          <div class="flex flex-col justify-center gap-1 bg-white px-4 py-4">
            <span class="text-meta font-semibold text-muted">{{ t('Total points', 'Total des points') }}</span>
            <span class="fig text-title font-semibold leading-tight">{{ b.stats.points.toLocaleString(locale()) }}<span class="text-meta font-medium text-muted">&nbsp;pts</span></span>
            <span class="text-meta text-muted">{{ t('{n} vote{s} received', '{n} vote{s} reçu{s}', { n: b.stats.votes, s: pl(b.stats.votes) }) }}</span>
          </div>
          <!-- points per criterion -->
          <ul class="grid gap-x-8 gap-y-3 bg-white px-4 py-4 sm:grid-cols-2">
            <li v-for="c in b.criteria" :key="c.id">
              <div class="flex justify-between gap-3"><span class="truncate font-semibold">{{ c.label }}</span><span class="fig shrink-0 font-semibold">{{ b.stats.byCriterion[c.id] ? pts(b.stats.byCriterion[c.id]) : '—' }}</span></div>
              <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-brand-soft" aria-hidden="true">
                <div class="h-full rounded-full bg-brand" :style="{ width: ((b.stats.byCriterion[c.id] ?? 0) / best(b)) * 100 + '%' }" />
              </div>
            </li>
          </ul>
        </div>

        <!-- every vote, named -->
        <details class="group border-t border-line">
          <summary class="flex cursor-pointer items-center gap-2 px-4 py-2.5 font-semibold text-brand transition-colors duration-150 hover:bg-subtle">
            <Icon name="chevron" :size="15" class="transition-transform duration-200 ease-out-expo group-open:rotate-90" />{{ t('Who voted, score by score ({n})', 'Qui a voté, note par note ({n})', { n: b.votes.length }) }}
          </summary>
          <div class="overflow-x-auto border-t border-line">
            <table class="table-x">
              <thead><tr><th>{{ t('Voter', 'Votant') }}</th><th v-for="c in b.criteria" :key="c.id" class="text-center">{{ c.label }}</th><th class="text-right">{{ t('When', 'Quand') }}</th></tr></thead>
              <tbody>
                <tr v-for="v in b.votes" :key="v.id">
                  <td class="font-semibold">{{ names.get(v.voter_employee_id) ?? '—' }}</td>
                  <td v-for="c in b.criteria" :key="c.id" class="fig text-center">{{ v.scores.get(c.id) ?? '—' }}</td>
                  <td class="whitespace-nowrap text-right text-meta text-muted">{{ timeAgo(v.created_at) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <!-- annual surveys: one row per category the employee is nominated in -->
      <section v-for="a in awards" :key="a.survey.id" class="panel mt-5 overflow-hidden">
        <div class="panel-head">
          <div class="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <RouterLink :to="`/admin/sondages/${a.survey.id}`" class="h-sec truncate hover:text-brand hover:underline">{{ a.survey.title }}</RouterLink>
            <StatusPill :status="surveyStatus(a.survey)" />
          </div>
          <span class="text-meta text-muted">{{ t('Nominated in {n} categor{y}', 'Nommé dans {n} catégorie{s}', { n: a.cats.length, y: a.cats.length === 1 ? 'y' : 'ies', s: pl(a.cats.length) }) }}</span>
        </div>
        <ul class="divide-y divide-line">
          <li v-for="c in a.cats" :key="c.id" class="flex items-center gap-3 px-4 py-2.5">
            <SignTile icon="trophy" :tone="c.rank === 1 ? 'yellow' : 'soft'" />
            <span class="min-w-0 flex-1 truncate font-semibold">{{ c.label }}</span>
            <span class="fig shrink-0 text-meta" :class="c.rank === 1 ? 'rounded-[4px] bg-momo px-1.5 py-0.5 font-semibold text-brand-deep' : 'text-muted'">
              {{ c.rank ? rankLabel(c.rank, c.of) : t('no vote yet', 'pas encore de vote') }}
            </span>
            <span class="fig w-16 shrink-0 text-right font-semibold">{{ votesLabel(c.votes) }}</span>
          </li>
        </ul>
      </section>

      <section class="panel mt-4">
        <div class="panel-head"><h2 class="h-sec">{{ t('Votes given', 'Votes donnés') }} <span class="fig ml-1 font-medium text-muted">{{ given.length }}</span></h2></div>
        <ul v-if="given.length" class="divide-y divide-line">
          <li v-for="v in given" :key="v.id" class="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2.5">
            <span v-if="v.target_employee_id" class="min-w-0 flex-1"><span class="text-muted">{{ t('Voted for', 'A voté pour') }}&nbsp;</span>
              <RouterLink :to="`/admin/employes/${v.target_employee_id}`" class="font-semibold text-brand-deep hover:underline">{{ names.get(v.target_employee_id) ?? '—' }}</RouterLink></span>
            <span v-else class="min-w-0 flex-1 text-muted">{{ t('Made a choice in {n} categor{y}', 'A fait un choix dans {n} catégorie{s}', { n: Object.keys(v.picks ?? {}).length, y: Object.keys(v.picks ?? {}).length === 1 ? 'y' : 'ies', s: pl(Object.keys(v.picks ?? {}).length) }) }}</span>
            <span class="text-meta text-muted">{{ surveyTitle.get(v.survey_id) }} · {{ timeAgo(v.created_at) }}</span>
          </li>
        </ul>
        <p v-else class="px-4 py-4 text-body text-muted">{{ t('Has not voted yet.', 'N’a pas encore voté.') }}</p>
      </section>
    </template>
  </div>
</template>
