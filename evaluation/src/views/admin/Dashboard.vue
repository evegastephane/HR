<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api, downloadCsv, pts, ranking, session, timeAgo, voteLink } from '../../lib/api'
import { annualResults, isAnnual, rankAt, votesLabel } from '../../lib/annual'
import { fmtDate, surveyStatus } from '../../lib/status'
import { attempt, toast } from '../../lib/toast'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import ActionButton from '../../components/staff/ActionButton.vue'
import Avatar from '../../components/staff/Avatar.vue'
import ConfirmAction from '../../components/staff/ConfirmAction.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import SignTile from '../../components/staff/SignTile.vue'
import StatStrip, { type Stat } from '../../components/staff/StatStrip.vue'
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
const annual = computed(() => isAnnual(survey.value))
const status = computed(() => (survey.value ? surveyStatus(survey.value) : 'closed'))
const votes = computed(() => data.value.votes.filter(v => v.survey_id === surveyId.value))
const voters = computed(() => data.value.employees.filter(e => e.active))
const rate = computed(() => (voters.value.length ? Math.round((votes.value.length / voters.value.length) * 100) : 0))
const todayCount = computed(() => votes.value.filter(v => new Date(v.created_at).toDateString() === new Date().toDateString()).length)

// quarterly: scores that count (this survey, people still eligible)
const excluded = computed(() => new Set(data.value.exclusions.filter(x => x.survey_id === surveyId.value).map(x => x.employee_id)))
const counted = computed(() => {
  const ids = new Set(votes.value.filter(v => v.target_employee_id && !excluded.value.has(v.target_employee_id)).map(v => v.id))
  return data.value.scores.filter(s => ids.has(s.vote_id))
})
const totalPts = computed(() => counted.value.reduce((a, s) => a + s.stars, 0))
const criteriaCount = computed(() => data.value.criteria.filter(c => c.survey_id === surveyId.value).length)

const top = computed(() => ranking(data.value, surveyId.value || null).slice(0, 6))
// annual: who leads each category (ties share the lead)
const leaders = computed(() => (annual.value ? annualResults(data.value, surveyId.value) : []).map(r => ({
  ...r, lead: r.votes ? r.rows.filter((_, i) => rankAt(r.rows, i) === 1) : [],
})))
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
  const m = Math.round((new Date(iso).getTime() - Date.now()) / 60000)
  if (m < 60) return `${Math.max(m, 1)} min`
  const h = Math.round(m / 60)
  if (h < 48) return `${h} h`
  return t('{n} days', '{n} jours', { n: Math.round(h / 24) })
}
const countdown = computed(() => {
  if (!survey.value) return ''
  if (status.value === 'scheduled') return t('Opens in {d}', 'Ouvre dans {d}', { d: until(start.value) })
  if (status.value === 'open' && survey.value.ends_at) return t('Closes in {d}', 'Ferme dans {d}', { d: until(survey.value.ends_at) })
  return ''
})

const stats = computed<Stat[]>(() => [
  { label: t('Votes received', 'Votes reçus'), value: votes.value.length,
    hint: todayCount.value ? t('+{n} today', '+{n} aujourd’hui', { n: todayCount.value }) : t('None today', 'Aucun aujourd’hui') },
  { label: t('Turnout', 'Participation'), value: rate.value, unit: '%',
    hint: t('{a} of {b} employees', '{a} sur {b} employés', { a: votes.value.length, b: voters.value.length }) },
  { label: t('To remind', 'À relancer'), value: missing.value.length,
    hint: missing.value.length ? t('have not voted yet', 'n’ont pas encore voté') : t('everyone has voted', 'tout le monde a voté') },
  annual.value
    ? { label: t('Categories', 'Catégories'), value: criteriaCount.value, hint: t('1 vote = 1 point', '1 vote = 1 point') }
    : { label: t('Points given', 'Points distribués'), value: totalPts.value.toLocaleString(locale()), unit: 'pts',
        hint: t('{n} score{s} · {c} criteria', '{n} note{s} · {c} critères', { n: counted.value.length, s: pl(counted.value.length), c: criteriaCount.value }) },
])

function copyLink() {
  navigator.clipboard.writeText(voteLink(surveyId.value))
  toast(t('Voting link copied', 'Lien de vote copié'))
}
async function endVote() {
  const ok = await attempt(() => api.update('surveys', { id: surveyId.value }, { active: false, closed_at: new Date().toISOString() }),
    t('Vote ended: the ranking is final', 'Vote terminé : le classement est définitif'))
  if (ok) reload()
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
    <!-- the survey itself is the page sign -->
    <PageHeader :title="survey ? survey.title : t('Home', 'Accueil')" icon="home">
      <template v-if="survey" #badge><StatusPill :status="status" /></template>
      <template v-if="survey" #description>
        <span class="inline-flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span class="inline-flex items-center gap-1.5"><Icon name="calendar" :size="13" />{{ fmtDate(start) }} – {{ end ? fmtDate(end) : t('no end date', 'sans date de fin') }}</span>
          <span v-if="countdown" class="inline-flex items-center gap-1.5 font-semibold text-brand-deep"><Icon name="clock" :size="13" />{{ countdown }}</span>
        </span>
      </template>
      <template v-else-if="!loading" #description>{{ t('No survey yet', 'Aucun sondage pour l’instant') }}</template>

      <template v-if="survey">
        <select v-if="data.surveys.length > 1" v-model="surveyId" class="field h-9 w-auto max-w-[13rem]" :aria-label="t('Survey shown', 'Sondage affiché')">
          <option v-for="s in data.surveys" :key="s.id" :value="s.id">{{ s.title }}</option>
        </select>
        <button v-if="status !== 'closed'" type="button" class="btn-quiet" @click="copyLink"><Icon name="link" :size="15" />{{ t('Copy link', 'Copier le lien') }}</button>
        <ConfirmAction v-if="status === 'open'" :title="t('End the vote now?', 'Terminer le vote maintenant ?')"
                       :text="t('Nobody will be able to vote any more and the ranking becomes final.', 'Plus personne ne pourra voter et le classement devient définitif.')"
                       :confirm-label="t('End the vote', 'Terminer le vote')" @confirm="endVote">
          <template #default="{ ask, open }">
            <ActionButton :aria-expanded="open" aria-haspopup="dialog" @click="ask">{{ t('End the vote', 'Terminer le vote') }}</ActionButton>
          </template>
        </ConfirmAction>
        <ActionButton v-else-if="status === 'scheduled'" :to="`/admin/sondages/${survey.id}`">{{ t('Review the survey', 'Revoir le sondage') }}</ActionButton>
        <ActionButton v-else to="/admin/classement">{{ t('Final ranking', 'Classement final') }}</ActionButton>
      </template>
    </PageHeader>

    <StateError v-if="error" class="mt-5" :message="error" @retry="reload" />

    <div v-else-if="loading" class="mt-5 space-y-4" aria-busy="true" :aria-label="t('Loading', 'Chargement')">
      <div class="skel h-[74px]" />
      <div class="grid gap-4 lg:grid-cols-2"><div class="skel h-72" /><div class="skel h-72" /></div>
      <div class="skel h-64" />
    </div>

    <!-- first run -->
    <section v-else-if="!survey" class="panel mt-5 flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center">
      <SignTile icon="clipboard" tone="yellow" size="md" />
      <div class="min-w-0 flex-1">
        <h2 class="h-sec">{{ t('Create the first survey', 'Créez le premier sondage') }}</h2>
        <p class="mt-0.5 max-w-[60ch] text-body text-muted">{{ t('Name, dates, criteria and the people who can be voted for. Then copy the link here and share it with the staff.', 'Nom, dates, critères et personnes votables. Copiez ensuite le lien ici et partagez-le avec le personnel.') }}</p>
      </div>
      <ActionButton to="/admin/sondages/nouveau" icon="plus">{{ t('New survey', 'Nouveau sondage') }}</ActionButton>
    </section>

    <template v-else>
      <StatStrip class="mt-5" :items="stats" :aria-label="t('Key figures', 'Chiffres clés')" />

      <!-- who leads, who to remind -->
      <div class="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <!-- annual: the leader of each category -->
        <section v-if="annual" class="panel overflow-hidden">
          <div class="panel-head">
            <h2 class="h-sec">{{ status === 'closed' ? t('Winners by category', 'Lauréats par catégorie') : t('Leading by category', 'En tête par catégorie') }}</h2>
            <RouterLink to="/admin/classement" class="link text-body">{{ t('See all', 'Voir tout') }}</RouterLink>
          </div>
          <ul class="divide-y divide-line">
            <li v-for="r in leaders" :key="r.category.id" class="flex items-center gap-3 px-4 py-2.5">
              <SignTile :icon="r.pick === 'department' ? 'building' : 'user'" :tone="r.lead.length ? 'yellow' : 'soft'" size="xs" />
              <span class="min-w-0 flex-1 leading-tight">
                <span class="block truncate text-meta text-muted">{{ r.category.label }}</span>
                <span v-if="r.lead.length" class="block truncate font-semibold">
                  <template v-if="r.lead.length > 1">{{ t('Tie:', 'Égalité :') }}&nbsp;</template>{{ r.lead.map(x => x.label).join(', ') }}
                </span>
                <span v-else class="block truncate text-muted">{{ t('No votes yet', 'Pas encore de vote') }}</span>
              </span>
              <span v-if="r.lead.length" class="fig shrink-0 font-semibold">{{ votesLabel(r.lead[0].votes) }}</span>
            </li>
            <li v-if="!leaders.length" class="px-4 py-10 text-center text-body text-muted">{{ t('This survey has no category yet.', 'Ce sondage n’a pas encore de catégorie.') }}</li>
          </ul>
        </section>

        <section v-else class="panel overflow-hidden">
          <div class="panel-head">
            <h2 class="h-sec">{{ status === 'closed' ? t('Final ranking', 'Classement final') : t('Provisional ranking', 'Classement provisoire') }}</h2>
            <RouterLink to="/admin/classement" class="link text-body">{{ t('See all', 'Voir tout') }}</RouterLink>
          </div>
          <ol v-if="top.length" class="divide-y divide-line">
            <li v-for="(r, i) in top" :key="r.employee.id">
              <RouterLink :to="`/admin/employes/${r.employee.id}`" class="flex items-center gap-3 px-4 py-2 transition-colors duration-150 hover:bg-subtle">
                <span class="fig grid size-6 shrink-0 place-items-center rounded-[4px] text-meta font-semibold"
                      :class="i === 0 ? 'bg-momo text-brand-deep' : 'bg-brand-soft text-brand'">{{ i + 1 }}</span>
                <Avatar :name="r.employee.name" size="sm" />
                <span class="min-w-0 flex-1 leading-tight">
                  <span class="block truncate font-semibold">{{ r.employee.name }}</span>
                  <span class="block truncate text-meta text-muted">{{ r.employee.department ?? '—' }} · {{ r.votes }} vote{{ pl(r.votes) }}</span>
                </span>
                <span class="hidden h-1 w-16 overflow-hidden rounded-full bg-brand-soft sm:block" aria-hidden="true">
                  <span class="block h-full rounded-full bg-brand transition-[width] duration-700 ease-out-expo" :style="{ width: (r.points / Math.max(top[0].points, 1)) * 100 + '%' }" />
                </span>
                <span class="fig w-16 shrink-0 text-right font-semibold">{{ pts(r.points) }}</span>
              </RouterLink>
            </li>
          </ol>
          <p v-else class="px-4 py-10 text-center text-body text-muted">{{ t('The ranking appears with the first votes.', 'Le classement apparaît avec les premiers votes.') }}</p>
        </section>

        <section id="relances" class="panel scroll-mt-6 overflow-hidden">
          <div class="panel-head">
            <h2 class="h-sec">{{ t('People to remind', 'Personnes à relancer') }} <span class="fig ml-1 font-medium text-muted">{{ missing.length }}</span></h2>
            <div v-if="missing.length" class="flex gap-1">
              <button type="button" class="btn-quiet h-8 px-2.5" @click="copyEmails"><Icon name="mail" :size="15" />{{ t('Copy emails', 'Copier les emails') }}</button>
              <button type="button" class="btn-icon" :aria-label="t('Export as CSV', 'Exporter en CSV')" :title="t('Export as CSV', 'Exporter en CSV')" @click="exportMissing"><Icon name="download" :size="16" /></button>
            </div>
          </div>
          <ul v-if="missing.length" class="max-h-[19.5rem] divide-y divide-line overflow-y-auto">
            <li v-for="e in missing" :key="e.id" class="flex items-center gap-3 px-4 py-2">
              <Avatar :name="e.name" size="sm" />
              <span class="min-w-0 flex-1 leading-tight">
                <span class="block truncate font-semibold">{{ e.name }}</span>
                <span class="block truncate text-meta text-muted">{{ e.email }}</span>
              </span>
              <span class="hidden max-w-[9rem] truncate text-meta text-muted sm:block">{{ e.department ?? '' }}</span>
            </li>
          </ul>
          <div v-else class="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <SignTile icon="check" tone="soft" />
            <p class="text-body text-muted">{{ t('Everyone has voted.', 'Tout le monde a voté.') }}</p>
          </div>
        </section>
      </div>

      <!-- latest votes -->
      <section class="panel mt-4 overflow-hidden">
        <div class="panel-head">
          <h2 class="h-sec">{{ t('Latest votes', 'Derniers votes') }}</h2>
          <RouterLink v-if="session.role === 'it'" to="/admin/votes" class="link text-body">{{ t('See all', 'Voir tout') }}</RouterLink>
        </div>
        <ul v-if="recent.length" class="divide-y divide-line">
          <li v-for="v in recent" :key="v.id" class="flex items-center gap-3 px-4 py-2">
            <Avatar :name="names.get(v.voter_employee_id) ?? '?'" size="sm" />
            <p class="line-clamp-2 min-w-0 flex-1 sm:truncate">
              <span class="font-semibold">{{ names.get(v.voter_employee_id) ?? t('Deleted employee', 'Employé supprimé') }}</span>
              <template v-if="v.target_employee_id">
                <span class="text-muted"> {{ t('voted for', 'a voté pour') }} </span>
                <RouterLink :to="`/admin/employes/${v.target_employee_id}`" class="font-semibold text-brand-deep hover:underline">{{ names.get(v.target_employee_id) ?? '—' }}</RouterLink>
              </template>
              <span v-else class="text-muted"> {{ t('voted', 'a voté') }}</span>
            </p>
            <span v-if="v.target_employee_id" class="fig shrink-0 font-semibold">{{ pts(votePts(v.id)) }}</span>
            <span v-else class="fig shrink-0 text-meta text-muted">{{ t('{n} categor{y}', '{n} catégorie{s}', { n: Object.keys(v.picks ?? {}).length, y: Object.keys(v.picks ?? {}).length === 1 ? 'y' : 'ies', s: pl(Object.keys(v.picks ?? {}).length) }) }}</span>
            <time class="hidden w-20 shrink-0 text-right text-meta text-muted sm:block" :datetime="v.created_at">{{ timeAgo(v.created_at) }}</time>
          </li>
        </ul>
        <p v-else class="px-4 py-10 text-center text-body text-muted">{{ t('No votes yet.', 'Pas encore de vote.') }}</p>
      </section>
    </template>
  </div>
</template>
