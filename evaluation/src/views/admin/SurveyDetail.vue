<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { api, pts, ranking, voteLink } from '../../lib/api'
import { fmtDate, surveyStatus } from '../../lib/status'
import { attempt, toast } from '../../lib/toast'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import Avatar from '../../components/staff/Avatar.vue'
import StatusPill from '../../components/staff/StatusPill.vue'
import { lang, pl, t } from '../../lib/i18n'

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
const top = computed(() => ranking(data.value, props.id).slice(0, 5))
const pct = computed(() => (actives.value.length ? Math.round((votes.value.length / actives.value.length) * 100) : 0))

function copy() {
  navigator.clipboard.writeText(voteLink(props.id))
  toast(t('Link copied', 'Lien copié'))
}
async function close() {
  if (!confirm(t('Close this survey? Nobody will be able to vote any more.', 'Clôturer ce sondage ? Plus personne ne pourra voter.'))) return
  if (await attempt(() => api.update('surveys', { id: props.id }, { active: false, closed_at: new Date().toISOString() }), t('Survey closed', 'Sondage clôturé'))) reload()
}
async function reopen() {
  const past = survey.value!.ends_at && new Date(survey.value!.ends_at) <= new Date()
  if (await attempt(() => api.update('surveys', { id: props.id }, { active: true, closed_at: null, ...(past ? { ends_at: null } : {}) }),
    past ? t('Survey reopened, with no end date', 'Sondage rouvert, sans date de fin') : t('Survey reopened', 'Sondage rouvert'))) reload()
}
async function del() {
  if (!confirm(t('Delete “{s}” and its {n} votes? This cannot be undone.', 'Supprimer « {s} » et ses {n} votes ? Action irréversible.', { s: survey.value!.title, n: votes.value.length }))) return
  if (await attempt(() => api.remove('surveys', { id: props.id }), t('Survey deleted', 'Sondage supprimé'))) router.replace('/admin/sondages')
}
</script>

<template>
  <div>
    <RouterLink to="/admin/sondages" class="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-muted hover:text-ink"><Icon name="arrowLeft" :size="15" />{{ t('Surveys', 'Sondages') }}</RouterLink>
    <StateError v-if="error" class="mt-6" :message="error" @retry="reload" />
    <div v-else-if="loading" class="mt-6 h-64 animate-pulse rounded-xl bg-line/60" />
    <p v-else-if="!survey" class="mt-6 text-muted">{{ t('This survey no longer exists.', 'Ce sondage n’existe plus.') }}</p>

    <template v-else>
      <div class="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="h-page">{{ survey.title }}</h1>
            <StatusPill :status="status" />
          </div>
          <p class="mt-1 text-sm text-muted">{{ t('Created on {d}', 'Créé le {d}', { d: fmtDate(survey.created_at, false) }) }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <RouterLink v-if="!locked" :to="`/admin/sondages/${id}/modifier`" class="btn-quiet"><Icon name="edit" :size="15" />{{ t('Edit', 'Modifier') }}</RouterLink>
          <button v-if="status !== 'closed'" class="btn-quiet" @click="close">{{ t('Close', 'Clôturer') }}</button>
          <button v-else class="btn-quiet" @click="reopen"><Icon name="rotate" :size="15" />{{ t('Reopen', 'Rouvrir') }}</button>
          <button class="btn-danger px-2.5" :aria-label="t('Delete {s}', 'Supprimer {s}', { s: survey.title })" :title="t('Delete', 'Supprimer')" @click="del"><Icon name="trash" :size="15" /></button>
        </div>
      </div>

      <p v-if="locked" class="mt-4 flex items-center gap-2 rounded-lg border border-line bg-white px-3.5 py-2.5 text-[0.8125rem] text-muted">
        <Icon name="key" :size="15" class="shrink-0" />{{ t('This survey has received votes: it can no longer be edited, only closed.', 'Ce sondage a reçu des votes : il ne peut plus être modifié, seulement clôturé.') }}
      </p>

      <!-- key facts -->
      <section class="panel mt-6 overflow-hidden">
        <dl class="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div class="p-5"><dt class="text-[0.8125rem] font-medium text-muted">{{ t('Opens', 'Ouverture') }}</dt><dd class="mt-1.5 font-semibold">{{ fmtDate(survey.starts_at ?? survey.created_at) }}</dd></div>
          <div class="p-5"><dt class="text-[0.8125rem] font-medium text-muted">{{ t('Closes', 'Fermeture') }}</dt>
            <dd class="mt-1.5 font-semibold">{{ survey.closed_at ? fmtDate(survey.closed_at) + t(' (manual)', ' (manuelle)') : survey.ends_at ? fmtDate(survey.ends_at) : t('No date', 'Aucune date') }}</dd></div>
          <div class="p-5"><dt class="text-[0.8125rem] font-medium text-muted">{{ t('Voted', 'Ont voté') }}</dt>
            <dd class="num mt-1.5 font-semibold">{{ t('{a} of {b}', '{a} sur {b}', { a: votes.length, b: actives.length }) }} <span class="font-normal text-muted">· {{ pct }}&nbsp;%</span></dd></div>
        </dl>
        <div v-if="status !== 'closed'" class="flex flex-col gap-2 border-t border-line bg-subtle px-5 py-3.5 sm:flex-row sm:items-center sm:gap-3">
          <label for="vote-link" class="shrink-0 text-[0.8125rem] font-medium text-muted">{{ t('Voting link', 'Lien de vote') }}</label>
          <input id="vote-link" :value="voteLink(id)" readonly class="field min-w-0 flex-1 text-[0.8125rem]" @focus="($event.target as HTMLInputElement).select()" />
          <button class="btn-primary" @click="copy"><Icon name="copy" :size="15" />{{ t('Copy link', 'Copier le lien') }}</button>
        </div>
      </section>

      <div class="mt-4 grid gap-4 lg:grid-cols-2">
        <section class="panel overflow-hidden">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="h-sec">{{ t('Criteria', 'Critères') }}</h2>
            <span class="num text-[0.8125rem] text-muted">{{ criteria.length }}</span>
          </div>
          <ol class="divide-y divide-line">
            <li v-for="(c, i) in criteria" :key="c.id" class="flex gap-3 px-5 py-3 text-sm">
              <span class="num grid size-6 shrink-0 place-items-center rounded-md bg-wash text-xs font-semibold text-navy">{{ i + 1 }}</span>
              <span class="min-w-0"><span class="font-medium">{{ c.label }}</span><span v-if="c.description" class="block text-[0.8125rem] text-muted">{{ c.description }}</span></span>
            </li>
          </ol>
          <div class="border-t border-line bg-subtle px-5 py-3 text-[0.8125rem]">
            <span class="num font-medium">{{ actives.length - excludedIds.size }}</span> {{ t('eligible {p}', '{p} éligible{s}', { p: lang === 'fr' ? 'personne' + pl(actives.length - excludedIds.size) : (actives.length - excludedIds.size === 1 ? 'person' : 'people'), s: pl(actives.length - excludedIds.size) }) }}
            <span class="text-muted">· {{ t('{n} not eligible', '{n} non éligible{s}', { n: excludedIds.size, s: pl(excludedIds.size) }) }}</span>
            <span v-if="excludedIds.size" class="mt-0.5 block text-xs text-muted">{{ data.employees.filter(e => excludedIds.has(e.id)).map(e => e.name).join(', ') }}</span>
          </div>
        </section>

        <section class="panel overflow-hidden">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 class="h-sec">{{ t('Leading', 'En tête') }}</h2>
            <RouterLink to="/admin/classement" class="text-[0.8125rem] font-medium text-navy hover:underline">{{ t('See all', 'Voir tout') }}</RouterLink>
          </div>
          <ol v-if="top.length" class="divide-y divide-line">
            <li v-for="(r, i) in top" :key="r.employee.id" class="flex items-center gap-3 px-5 py-2.5">
              <span class="num grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold" :class="i === 0 ? 'bg-momo text-ink' : 'bg-subtle text-muted ring-1 ring-line'">{{ i + 1 }}</span>
              <Avatar :name="r.employee.name" size="sm" />
              <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ r.employee.name }}</span>
              <span class="num text-sm font-semibold">{{ pts(r.points) }}</span>
            </li>
          </ol>
          <p v-else class="px-5 py-8 text-center text-sm text-muted">{{ t('No votes yet.', 'Pas encore de vote.') }}</p>
        </section>
      </div>
    </template>
  </div>
</template>
