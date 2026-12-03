<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { downloadCsv, pts, ranking, timeAgo, voteLink } from '../../lib/api'
import { fmtDate, surveyStatus } from '../../lib/status'
import { toast } from '../../lib/toast'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import Avatar from '../../components/staff/Avatar.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import ParticipationChart from '../../components/staff/ParticipationChart.vue'
import StatusPill from '../../components/staff/StatusPill.vue'
import { locale, pl, t } from '../../lib/i18n'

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
const totalPts = computed(() => counted.value.reduce((a, s) => a + s.stars, 0))
const criteria = computed(() => data.value.criteria.filter(c => c.survey_id === surveyId.value).map(c => {
  const sc = counted.value.filter(s => s.criterion_id === c.id)
  return { c, sum: sc.reduce((a, s) => a + s.stars, 0), n: sc.length }
}))
const bestCrit = computed(() => criteria.value.reduce((m, x) => (x.sum > m ? x.sum : m), 0))

const top = computed(() => ranking(data.value, surveyId.value || null).slice(0, 5))
const names = computed(() => new Map(data.value.employees.map(e => [e.id, e.name])))
const votePts = (id: string) => data.value.scores.filter(s => s.vote_id === id).reduce((a, s) => a + s.stars, 0)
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
  return t('{n} days', '{n} jours', { n: Math.round(h / 24) })
}
const countdown = computed(() => {
  if (!survey.value) return ''
  if (status.value === 'scheduled') return t('Opens in {d}', 'Ouvre dans {d}', { d: until(start.value) })
  if (status.value === 'open' && survey.value.ends_at) return t('Closes in {d}', 'Ferme dans {d}', { d: until(survey.value.ends_at) })
  return ''
})

function copyLink() {
  navigator.clipboard.writeText(voteLink(surveyId.value))
  toast(t('Voting link copied', 'Lien de vote copié'))
}
function copyEmails() {
  navigator.clipboard.writeText(missing.value.map(e => e.email).join('; '))
  toast(t('{n} email{s} copied', '{n} email{s} copié{s}', { n: missing.value.length, s: pl(missing.value.length) }))
}
function exportMissing() {
  downloadCsv(t('not-voted-yet.csv', 'pas-encore-vote.csv'), [[t('Name', 'Nom'), 'Email', t('Department', 'Service')], ...missing.value.map(e => [e.name, e.email, e.department ?? ''])])
}
</script>

<template>
  <div>
    <!-- the survey itself is the page title -->
    <PageHeader :title="survey ? survey.title : t('Overview', 'Vue d’ensemble')">
      <template #description>
        <span v-if="survey" class="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusPill :status="status" />
          <span class="inline-flex items-center gap-1.5"><Icon name="calendar" :size="14" />{{ fmtDate(start) }} – {{ end ? fmtDate(end) : t('no end date', 'sans date de fin') }}</span>
          <span v-if="countdown" class="font-medium text-ink">{{ countdown }}</span>
        </span>
      </template>
      <select v-if="data.surveys.length > 1" v-model="surveyId" class="field w-auto max-w-[14rem]" :aria-label="t('Survey shown', 'Sondage affiché')">
        <option v-for="s in data.surveys" :key="s.id" :value="s.id">{{ s.title }}</option>
      </select>
      <div v-if="survey && status !== 'closed'" class="flex w-full gap-2 sm:w-auto">
        <input :value="voteLink(survey.id)" readonly :aria-label="t('Voting link', 'Lien de vote')" class="field min-w-0 flex-1 bg-subtle text-[0.8125rem] text-muted sm:w-56 sm:flex-none"
               @focus="($event.target as HTMLInputElement).select()" />
        <button class="btn-primary" @click="copyLink"><Icon name="copy" :size="15" />{{ t('Copy link', 'Copier le lien') }}</button>
      </div>
    </PageHeader>

    <StateError v-if="error" class="mt-6" :message="error" @retry="reload" />
    <div v-else-if="loading" class="mt-6 space-y-4" aria-busy="true">
      <div class="h-20 animate-pulse rounded-xl bg-line/60" />
      <div class="grid grid-cols-2 gap-4 xl:grid-cols-4"><div v-for="n in 4" :key="n" class="h-28 animate-pulse rounded-xl bg-line/60" /></div>
      <div class="h-80 animate-pulse rounded-xl bg-line/60" />
    </div>

    <section v-else-if="!survey" class="panel mt-6 flex flex-col items-start gap-3 p-6">
      <h2 class="h-sec">{{ t('No surveys yet', 'Aucun sondage pour l’instant') }}</h2>
      <p class="text-sm text-muted">{{ t('Create a survey to get the link to share with employees.', 'Créez un sondage pour obtenir le lien à partager avec les employés.') }}</p>
      <RouterLink to="/admin/sondages/nouveau" class="btn-primary"><Icon name="plus" :size="16" />{{ t('Create a survey', 'Créer un sondage') }}</RouterLink>
    </section>

    <template v-else>
      <!-- key figures -->
      <section class="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-4" :aria-label="t('Key figures', 'Chiffres clés')">
        <article class="panel p-4 sm:p-5">
          <h2 class="text-[0.8125rem] font-medium text-muted">{{ t('Votes received', 'Votes reçus') }}</h2>
          <p class="num mt-2.5 text-[1.75rem] font-semibold leading-none tracking-[-0.02em]">{{ votes.length }}</p>
          <p class="mt-2.5 text-xs text-muted">{{ todayCount ? t('+{n} today', '+{n} aujourd’hui', { n: todayCount }) : t('None today', 'Aucun aujourd’hui') }}</p>
        </article>
        <article class="panel p-4 sm:p-5">
          <h2 class="text-[0.8125rem] font-medium text-muted">{{ t('Turnout', 'Participation') }}</h2>
          <p class="num mt-2.5 text-[1.75rem] font-semibold leading-none tracking-[-0.02em]">{{ rate }}<span class="text-lg font-medium text-muted">&nbsp;%</span></p>
          <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <div class="h-full rounded-full bg-navy transition-[width] duration-700 ease-out-expo" :style="{ width: Math.min(rate, 100) + '%' }" />
          </div>
          <p class="num mt-2 text-xs text-muted">{{ t('{a} of {b} employees', '{a} sur {b} employés', { a: votes.length, b: voters.length }) }}</p>
        </article>
        <article class="panel p-4 sm:p-5">
          <h2 class="text-[0.8125rem] font-medium text-muted">{{ t('Points given', 'Points distribués') }}</h2>
          <p class="num mt-2.5 text-[1.75rem] font-semibold leading-none tracking-[-0.02em]">{{ totalPts.toLocaleString(locale()) }}<span class="text-lg font-medium text-muted">&nbsp;pts</span></p>
          <p class="num mt-2.5 text-xs text-muted">{{ t('{n} score{s} across {c} criteria', '{n} note{s} sur {c} critères', { n: counted.length, s: pl(counted.length), c: criteria.length }) }}</p>
        </article>
        <article class="panel p-4 sm:p-5">
          <h2 class="text-[0.8125rem] font-medium text-muted">{{ t('To remind', 'À relancer') }}</h2>
          <p class="num mt-2.5 text-[1.75rem] font-semibold leading-none tracking-[-0.02em]">{{ missing.length }}</p>
          <a href="#relances" class="mt-2.5 inline-block text-xs font-medium text-navy hover:underline">{{ missing.length ? t('See the list', 'Voir la liste') : t('Everyone has voted', 'Tout le monde a voté') }}</a>
        </article>
      </section>

      <!-- participation over time -->
      <section class="panel mt-4 p-4 sm:p-6">
        <div class="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 class="h-sec">{{ t('Turnout over time', 'Participation dans le temps') }}</h2>
            <p class="num mt-1 text-2xl font-semibold tracking-[-0.02em]">{{ votes.length }} vote{{ pl(votes.length) }}<span class="text-base font-medium text-muted"> · {{ t('{r} % of employees', '{r} % des employés', { r: rate }) }}</span></p>
          </div>
          <p class="flex items-center gap-4 text-xs text-muted" aria-hidden="true">
            <span class="inline-flex items-center gap-1.5"><span class="h-0.5 w-4 rounded-full bg-navy" />{{ t('Cumulative votes', 'Votes cumulés') }}</span>
            <span class="inline-flex items-center gap-1.5"><span class="w-4 border-t border-dashed border-[#a3abb6]" />{{ t('Target', 'Objectif') }}</span>
          </p>
        </div>
        <ParticipationChart class="mt-6" :votes="votes.map(v => v.created_at)" :start="start" :end="end" :total="voters.length" />
      </section>

      <!-- ranking + criteria -->
      <div class="mt-4 grid gap-4 xl:grid-cols-2">
        <section class="panel overflow-hidden">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="h-sec">{{ t('Ranking', 'Classement') }}</h2>
            <RouterLink to="/admin/classement" class="text-[0.8125rem] font-medium text-navy hover:underline">{{ t('See all', 'Voir tout') }}</RouterLink>
          </div>
          <ol v-if="top.length" class="divide-y divide-line">
            <li v-for="(r, i) in top" :key="r.employee.id">
              <RouterLink :to="`/admin/employes/${r.employee.id}`" class="flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-subtle">
                <span class="num grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold"
                      :class="i === 0 ? 'bg-momo text-ink' : 'bg-subtle text-muted ring-1 ring-line'">{{ i + 1 }}</span>
                <Avatar :name="r.employee.name" size="sm" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-medium">{{ r.employee.name }}</span>
                  <span class="block truncate text-xs text-muted">{{ r.employee.department ?? '—' }} · {{ r.votes }} vote{{ pl(r.votes) }}</span>
                </span>
                <span class="hidden h-1.5 w-20 overflow-hidden rounded-full bg-line sm:block" aria-hidden="true">
                  <span class="block h-full rounded-full" :class="i === 0 ? 'bg-momo' : 'bg-navy'" :style="{ width: (r.points / Math.max(top[0].points, 1)) * 100 + '%' }" />
                </span>
                <span class="num w-16 text-right text-sm font-semibold">{{ pts(r.points) }}</span>
              </RouterLink>
            </li>
          </ol>
          <p v-else class="px-5 py-8 text-center text-sm text-muted">{{ t('The ranking will appear after the first votes.', 'Le classement apparaîtra après les premiers votes.') }}</p>
        </section>

        <section class="panel overflow-hidden">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="h-sec">{{ t('Points by criterion', 'Points par critère') }}</h2>
            <span class="text-[0.8125rem] text-muted">{{ t('total', 'cumul') }}</span>
          </div>
          <ul v-if="criteria.length" class="space-y-3.5 px-5 py-4">
            <li v-for="x in criteria" :key="x.c.id">
              <div class="flex items-baseline justify-between gap-3 text-sm">
                <span class="truncate" :class="x.n && x.sum === bestCrit ? 'font-semibold' : 'font-medium'">{{ x.c.label }}</span>
                <span class="num shrink-0 font-semibold">{{ x.n ? pts(x.sum) : '—' }}</span>
              </div>
              <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <div class="h-full rounded-full bg-navy transition-[width] duration-700 ease-out-expo"
                     :style="{ width: (x.sum / Math.max(bestCrit, 1)) * 100 + '%' }" />
              </div>
            </li>
          </ul>
          <p v-else class="px-5 py-8 text-center text-sm text-muted">{{ t('This survey has no criteria.', 'Ce sondage n’a pas de critère.') }}</p>
        </section>
      </div>

      <!-- recent votes + reminders -->
      <div class="mt-4 grid gap-4 xl:grid-cols-2">
        <section class="panel overflow-hidden">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="h-sec">{{ t('Recent votes', 'Votes récents') }}</h2>
            <RouterLink to="/admin/votes" class="text-[0.8125rem] font-medium text-navy hover:underline">{{ t('See all', 'Voir tout') }}</RouterLink>
          </div>
          <ul v-if="recent.length" class="divide-y divide-line">
            <li v-for="v in recent" :key="v.id" class="flex items-center gap-3 px-5 py-2.5">
              <Avatar :name="names.get(v.voter_employee_id) ?? '?'" size="sm" />
              <p class="line-clamp-2 min-w-0 flex-1 text-sm sm:truncate">
                <span class="font-medium">{{ names.get(v.voter_employee_id) ?? t('Deleted employee', 'Employé supprimé') }}</span>
                <span class="text-muted"> {{ t('rated', 'a évalué') }} </span>
                <RouterLink :to="`/admin/employes/${v.target_employee_id}`" class="font-medium hover:text-navy">{{ names.get(v.target_employee_id) ?? '—' }}</RouterLink>
              </p>
              <span class="num shrink-0 text-sm font-medium">{{ pts(votePts(v.id)) }}</span>
              <time class="hidden w-20 shrink-0 text-right text-xs text-muted sm:block" :datetime="v.created_at">{{ timeAgo(v.created_at) }}</time>
            </li>
          </ul>
          <p v-else class="px-5 py-8 text-center text-sm text-muted">{{ t('No votes yet.', 'Pas encore de vote.') }}</p>
        </section>

        <section id="relances" class="panel scroll-mt-24 overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
            <h2 class="h-sec">{{ t('Not voted yet', 'Pas encore voté') }} <span class="num ml-1 font-normal text-muted">{{ missing.length }}</span></h2>
            <div v-if="missing.length" class="flex gap-1.5">
              <button class="btn-quiet h-8 px-2.5 text-[0.8125rem]" @click="copyEmails"><Icon name="mail" :size="15" />{{ t('Copy emails', 'Copier les emails') }}</button>
              <button class="btn-icon" :aria-label="t('Export as CSV', 'Exporter en CSV')" :title="t('Export as CSV', 'Exporter en CSV')" @click="exportMissing"><Icon name="download" :size="16" /></button>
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
          <p v-else class="px-5 py-8 text-center text-sm text-muted">{{ t('Everyone has voted.', 'Tout le monde a voté.') }}</p>
        </section>
      </div>
    </template>
  </div>
</template>
