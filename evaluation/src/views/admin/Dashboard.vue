<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { downloadCsv, fmt, ranking, timeAgo, voteLink } from '../../lib/api'
import { fmtDate, surveyStatus } from '../../lib/status'
import { toast } from '../../lib/toast'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import Avatar from '../../components/staff/Avatar.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import ParticipationChart from '../../components/staff/ParticipationChart.vue'
import StatusPill from '../../components/staff/StatusPill.vue'

const { data, loading, error, reload } = useSnapshot()

// default to the survey HR cares about: open, else next scheduled, else latest
const surveyId = ref('')
watch(() => data.value.surveys, s => {
  if (surveyId.value && s.some(x => x.id === surveyId.value)) return
  surveyId.value = (s.find(x => surveyStatus(x) === 'open') ?? s.find(x => surveyStatus(x) === 'scheduled') ?? s[0])?.id ?? ''
}, { immediate: true })

const survey = computed(() => data.value.surveys.find(s => s.id === surveyId.value) ?? null)
const status = computed(() => (survey.value ? surveyStatus(survey.value) : 'closed'))
const votes = computed(() => data.value.votes.filter(v => v.survey_id === surveyId.value))
const voters = computed(() => data.value.employees.filter(e => e.active))
const rate = computed(() => (voters.value.length ? Math.round((votes.value.length / voters.value.length) * 100) : 0))
const todayCount = computed(() => votes.value.filter(v => new Date(v.created_at).toDateString() === new Date().toDateString()).length)

// scores that count: this survey, people still eligible
const excluded = computed(() => new Set(data.value.exclusions.filter(x => x.survey_id === surveyId.value).map(x => x.employee_id)))
const counted = computed(() => {
  const ids = new Map(votes.value.filter(v => !excluded.value.has(v.target_employee_id)).map(v => [v.id, v]))
  return data.value.scores.filter(s => ids.has(s.vote_id))
})
const avgAll = computed(() => (counted.value.length ? counted.value.reduce((a, s) => a + s.stars, 0) / counted.value.length : 0))
const criteria = computed(() => data.value.criteria.filter(c => c.survey_id === surveyId.value).map(c => {
  const sc = counted.value.filter(s => s.criterion_id === c.id)
  return { c, avg: sc.length ? sc.reduce((a, s) => a + s.stars, 0) / sc.length : 0, n: sc.length }
}))
const bestCrit = computed(() => criteria.value.reduce((m, x) => (x.avg > m ? x.avg : m), 0))

const top = computed(() => ranking(data.value, surveyId.value || null).slice(0, 5))
const names = computed(() => new Map(data.value.employees.map(e => [e.id, e.name])))
const voteAvg = (id: string) => {
  const sc = data.value.scores.filter(s => s.vote_id === id)
  return sc.length ? sc.reduce((a, s) => a + s.stars, 0) / sc.length : 0
}
const recent = computed(() => votes.value.slice(0, 6))
const missing = computed(() => {
  const voted = new Set(votes.value.map(v => v.voter_employee_id))
  return voters.value.filter(e => !voted.has(e.id))
})

const start = computed(() => survey.value?.starts_at ?? survey.value?.created_at ?? '')
const end = computed(() => survey.value?.closed_at ?? survey.value?.ends_at ?? null)
function until(iso: string) {
  const ms = new Date(iso).getTime() - Date.now()
  const m = Math.round(ms / 60000)
  if (m < 60) return `${Math.max(m, 1)} min`
  const h = Math.round(m / 60)
  if (h < 48) return `${h} h`
  return `${Math.round(h / 24)} jours`
}
const countdown = computed(() => {
  if (!survey.value) return ''
  if (status.value === 'scheduled') return `Ouvre dans ${until(start.value)}`
  if (status.value === 'open' && survey.value.ends_at) return `Ferme dans ${until(survey.value.ends_at)}`
  return ''
})

function copyLink() {
  navigator.clipboard.writeText(voteLink(surveyId.value))
  toast('Lien de vote copié')
}
function copyEmails() {
  navigator.clipboard.writeText(missing.value.map(e => e.email).join('; '))
  toast(`${missing.value.length} email${missing.value.length > 1 ? 's' : ''} copié${missing.value.length > 1 ? 's' : ''}`)
}
function exportMissing() {
  downloadCsv('pas-encore-vote.csv', [['Nom', 'Email', 'Service'], ...missing.value.map(e => [e.name, e.email, e.department ?? ''])])
}
const todayLabel = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase())
</script>

<template>
  <div>
    <PageHeader title="Vue d’ensemble" :description="todayLabel">
      <select v-if="data.surveys.length > 1" v-model="surveyId" class="field w-auto max-w-[16rem]" aria-label="Sondage affiché">
        <option v-for="s in data.surveys" :key="s.id" :value="s.id">{{ s.title }}</option>
      </select>
    </PageHeader>

    <StateError v-if="error" class="mt-6" :message="error" @retry="reload" />
    <div v-else-if="loading" class="mt-6 space-y-4" aria-busy="true">
      <div class="h-20 animate-pulse rounded-xl bg-line/60" />
      <div class="grid grid-cols-2 gap-4 xl:grid-cols-4"><div v-for="n in 4" :key="n" class="h-28 animate-pulse rounded-xl bg-line/60" /></div>
      <div class="h-80 animate-pulse rounded-xl bg-line/60" />
    </div>

    <section v-else-if="!survey" class="panel mt-6 flex flex-col items-start gap-3 p-6">
      <h2 class="h-sec">Aucun sondage pour l’instant</h2>
      <p class="text-sm text-muted">Créez un sondage pour obtenir le lien à partager avec les employés.</p>
      <RouterLink to="/admin/sondages/nouveau" class="btn-primary"><Icon name="plus" :size="16" />Créer un sondage</RouterLink>
    </section>

    <template v-else>
      <!-- survey strip -->
      <section class="panel mt-6 flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2.5">
            <RouterLink :to="`/admin/sondages/${survey.id}`" class="truncate text-base font-semibold tracking-[-0.01em] hover:text-navy">{{ survey.title }}</RouterLink>
            <StatusPill :status="status" />
          </div>
          <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] text-muted">
            <span class="inline-flex items-center gap-1.5"><Icon name="calendar" :size="14" />{{ fmtDate(start) }} → {{ end ? fmtDate(end) : 'sans date de fin' }}</span>
            <span v-if="countdown" class="font-medium text-ink">{{ countdown }}</span>
          </p>
        </div>
        <div v-if="status !== 'closed'" class="flex min-w-0 items-center gap-2 lg:w-[26rem]">
          <input :value="voteLink(survey.id)" readonly aria-label="Lien de vote" class="field min-w-0 flex-1 bg-subtle text-[0.8125rem] text-muted"
                 @focus="($event.target as HTMLInputElement).select()" />
          <button class="btn-primary" @click="copyLink"><Icon name="copy" :size="15" />Copier</button>
        </div>
      </section>

      <!-- key figures -->
      <section class="mt-4 grid grid-cols-2 gap-4 xl:grid-cols-4" aria-label="Chiffres clés">
        <article class="panel p-4 sm:p-5">
          <h2 class="text-[0.8125rem] font-medium text-muted">Votes reçus</h2>
          <p class="num mt-2.5 text-[1.75rem] font-semibold leading-none tracking-[-0.02em]">{{ votes.length }}</p>
          <p class="mt-2.5 text-xs text-muted">{{ todayCount ? `+${todayCount} aujourd’hui` : 'Aucun aujourd’hui' }}</p>
        </article>
        <article class="panel p-4 sm:p-5">
          <h2 class="text-[0.8125rem] font-medium text-muted">Participation</h2>
          <p class="num mt-2.5 text-[1.75rem] font-semibold leading-none tracking-[-0.02em]">{{ rate }}<span class="text-lg font-medium text-muted">&nbsp;%</span></p>
          <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <div class="h-full rounded-full bg-navy transition-[width] duration-700 ease-out-expo" :style="{ width: Math.min(rate, 100) + '%' }" />
          </div>
          <p class="num mt-2 text-xs text-muted">{{ votes.length }} sur {{ voters.length }} employés</p>
        </article>
        <article class="panel p-4 sm:p-5">
          <h2 class="text-[0.8125rem] font-medium text-muted">Note moyenne</h2>
          <p class="num mt-2.5 text-[1.75rem] font-semibold leading-none tracking-[-0.02em]">{{ counted.length ? fmt(avgAll) : '—' }}<span class="text-lg font-medium text-muted">/5</span></p>
          <p class="num mt-2.5 text-xs text-muted">{{ counted.length }} note{{ counted.length > 1 ? 's' : '' }} sur {{ criteria.length }} critères</p>
        </article>
        <article class="panel p-4 sm:p-5">
          <h2 class="text-[0.8125rem] font-medium text-muted">À relancer</h2>
          <p class="num mt-2.5 text-[1.75rem] font-semibold leading-none tracking-[-0.02em]">{{ missing.length }}</p>
          <a href="#relances" class="mt-2.5 inline-block text-xs font-medium text-navy hover:underline">{{ missing.length ? 'Voir la liste' : 'Tout le monde a voté' }}</a>
        </article>
      </section>

      <!-- participation over time -->
      <section class="panel mt-4 p-4 sm:p-6">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="h-sec">Participation dans le temps</h2>
          <p class="flex items-center gap-4 text-xs text-muted" aria-hidden="true">
            <span class="inline-flex items-center gap-1.5"><span class="h-0.5 w-4 rounded-full bg-navy" />Votes cumulés</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-4 border-t border-dashed border-[#a3abb6]" />Objectif</span>
          </p>
        </div>
        <ParticipationChart class="mt-8" :votes="votes.map(v => v.created_at)" :start="start" :end="end" :total="voters.length" />
      </section>

      <!-- ranking + criteria -->
      <div class="mt-4 grid gap-4 xl:grid-cols-2">
        <section class="panel overflow-hidden">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="h-sec">Classement</h2>
            <RouterLink to="/admin/classement" class="text-[0.8125rem] font-medium text-navy hover:underline">Voir tout</RouterLink>
          </div>
          <ol v-if="top.length" class="divide-y divide-line">
            <li v-for="(r, i) in top" :key="r.employee.id">
              <RouterLink :to="`/admin/employes/${r.employee.id}`" class="flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-subtle">
                <span class="num grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold"
                      :class="i === 0 ? 'bg-momo text-ink' : 'bg-subtle text-muted ring-1 ring-line'">{{ i + 1 }}</span>
                <Avatar :name="r.employee.name" size="sm" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-medium">{{ r.employee.name }}</span>
                  <span class="block truncate text-xs text-muted">{{ r.employee.department ?? '—' }} · {{ r.votes }} vote{{ r.votes > 1 ? 's' : '' }}</span>
                </span>
                <span class="hidden h-1.5 w-20 overflow-hidden rounded-full bg-line sm:block" aria-hidden="true">
                  <span class="block h-full rounded-full" :class="i === 0 ? 'bg-momo' : 'bg-navy'" :style="{ width: (r.avg / 5) * 100 + '%' }" />
                </span>
                <span class="num w-12 text-right text-sm font-semibold">{{ fmt(r.avg) }}<span class="text-xs font-normal text-muted">/5</span></span>
              </RouterLink>
            </li>
          </ol>
          <p v-else class="px-5 py-8 text-center text-sm text-muted">Le classement apparaîtra après les premiers votes.</p>
        </section>

        <section class="panel overflow-hidden">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="h-sec">Moyenne par critère</h2>
            <span class="text-[0.8125rem] text-muted">sur 5</span>
          </div>
          <ul v-if="criteria.length" class="space-y-3.5 px-5 py-4">
            <li v-for="x in criteria" :key="x.c.id">
              <div class="flex items-baseline justify-between gap-3 text-sm">
                <span class="truncate font-medium">{{ x.c.label }}</span>
                <span class="num shrink-0 font-semibold">{{ x.n ? fmt(x.avg) : '—' }}</span>
              </div>
              <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <div class="h-full rounded-full transition-[width] duration-700 ease-out-expo"
                     :class="x.n && x.avg === bestCrit ? 'bg-momo' : 'bg-navy'" :style="{ width: (x.avg / 5) * 100 + '%' }" />
              </div>
            </li>
          </ul>
          <p v-else class="px-5 py-8 text-center text-sm text-muted">Ce sondage n’a pas de critère.</p>
        </section>
      </div>

      <!-- recent votes + reminders -->
      <div class="mt-4 grid gap-4 xl:grid-cols-2">
        <section class="panel overflow-hidden">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="h-sec">Votes récents</h2>
            <RouterLink to="/admin/votes" class="text-[0.8125rem] font-medium text-navy hover:underline">Voir tout</RouterLink>
          </div>
          <ul v-if="recent.length" class="divide-y divide-line">
            <li v-for="v in recent" :key="v.id" class="flex items-center gap-3 px-5 py-2.5">
              <Avatar :name="names.get(v.voter_employee_id) ?? '?'" size="sm" />
              <p class="line-clamp-2 min-w-0 flex-1 text-sm sm:truncate">
                <span class="font-medium">{{ names.get(v.voter_employee_id) ?? 'Employé supprimé' }}</span>
                <span class="text-muted"> a évalué </span>
                <RouterLink :to="`/admin/employes/${v.target_employee_id}`" class="font-medium hover:text-navy">{{ names.get(v.target_employee_id) ?? '—' }}</RouterLink>
              </p>
              <span class="num shrink-0 text-sm font-medium">{{ fmt(voteAvg(v.id)) }}<span class="text-xs font-normal text-muted">/5</span></span>
              <time class="hidden w-20 shrink-0 text-right text-xs text-muted sm:block" :datetime="v.created_at">{{ timeAgo(v.created_at) }}</time>
            </li>
          </ul>
          <p v-else class="px-5 py-8 text-center text-sm text-muted">Pas encore de vote.</p>
        </section>

        <section id="relances" class="panel scroll-mt-24 overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
            <h2 class="h-sec">Pas encore voté <span class="num ml-1 font-normal text-muted">{{ missing.length }}</span></h2>
            <div v-if="missing.length" class="flex gap-1.5">
              <button class="btn-quiet h-8 px-2.5 text-[0.8125rem]" @click="copyEmails"><Icon name="mail" :size="15" />Copier les emails</button>
              <button class="btn-icon" aria-label="Exporter en CSV" title="Exporter en CSV" @click="exportMissing"><Icon name="download" :size="16" /></button>
            </div>
          </div>
          <ul v-if="missing.length" class="max-h-[22.5rem] divide-y divide-line overflow-y-auto">
            <li v-for="e in missing" :key="e.id" class="flex items-center gap-3 px-5 py-2.5">
              <Avatar :name="e.name" size="sm" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{{ e.name }}</span>
                <span class="block truncate text-xs text-muted">{{ e.email }}</span>
              </span>
              <span class="hidden truncate text-xs text-muted sm:block">{{ e.department ?? '' }}</span>
            </li>
          </ul>
          <p v-else class="px-5 py-8 text-center text-sm text-muted">Tout le monde a voté.</p>
        </section>
      </div>
    </template>
  </div>
</template>
