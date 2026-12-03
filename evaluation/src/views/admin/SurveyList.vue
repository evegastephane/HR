<script setup lang="ts">
import { computed } from 'vue'
import { fmtDate, surveyStatus } from '../../lib/status'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import StatusPill from '../../components/staff/StatusPill.vue'
import { pl, t } from '../../lib/i18n'

const { data, loading, error, reload } = useSnapshot()

const rows = computed(() => data.value.surveys.map(s => {
  const votes = data.value.votes.filter(v => v.survey_id === s.id).length
  const excluded = data.value.exclusions.filter(x => x.survey_id === s.id).length
  return {
    s, votes,
    status: surveyStatus(s),
    criteria: data.value.criteria.filter(c => c.survey_id === s.id).length,
    eligible: data.value.employees.filter(e => e.active).length - excluded,
  }
}))
</script>

<template>
  <div>
    <PageHeader :title="t('Surveys', 'Sondages')" :description="t('{n} survey{s} in total', '{n} sondage{s} au total', { n: data.surveys.length, s: pl(data.surveys.length) })">
      <RouterLink to="/admin/sondages/nouveau" class="btn-primary"><Icon name="plus" :size="15" />{{ t('New survey', 'Nouveau sondage') }}</RouterLink>
    </PageHeader>

    <StateError v-if="error" class="mt-6" :message="error" @retry="reload" />
    <div v-else-if="loading" class="mt-6 h-48 animate-pulse rounded-xl bg-line/60" />

    <!-- empty: invite to create -->
    <RouterLink v-else-if="!rows.length" to="/admin/sondages/nouveau"
                class="mt-6 flex flex-col items-center gap-3 rounded-xl border border-dashed border-[#c9d0d9] bg-white px-6 py-14 text-center transition hover:border-navy/50">
      <span class="grid size-12 place-items-center rounded-xl bg-momo text-ink"><Icon name="plus" :size="22" /></span>
      <span class="text-base font-semibold">{{ t('Create your first survey', 'Créer votre premier sondage') }}</span>
      <span class="max-w-sm text-sm text-muted">{{ t('Title, dates, criteria, eligible people: in 4 steps.', 'Titre, dates, critères, personnes éligibles : en 4\u00a0étapes.') }}</span>
    </RouterLink>

    <!-- history -->
    <ul v-else class="mt-6 space-y-3">
      <li v-for="r in rows" :key="r.s.id">
        <RouterLink :to="`/admin/sondages/${r.s.id}`"
                    class="panel group flex flex-col gap-4 p-4 transition-colors hover:border-[#c9d0d9] sm:p-5 md:flex-row md:items-center">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2.5">
              <h2 class="truncate text-[0.9375rem] font-semibold">{{ r.s.title }}</h2>
              <StatusPill :status="r.status" />
              <span v-if="r.votes" class="inline-flex items-center gap-1 text-xs font-semibold text-muted" :title="t('A survey that has received votes can no longer be edited', 'Un sondage qui a reçu des votes ne peut plus être modifié')">
                <Icon name="key" :size="13" />{{ t('Locked', 'Verrouillé') }}
              </span>
            </div>
            <p class="mt-1 text-sm text-muted">
              {{ t('From', 'Du') }} {{ fmtDate(r.s.starts_at ?? r.s.created_at) }}
              <template v-if="r.s.closed_at || r.s.ends_at"> {{ t('to', 'au') }} {{ fmtDate(r.s.closed_at ?? r.s.ends_at) }}</template>
              <template v-else> · {{ t('no end date', 'sans date de fin') }}</template>
            </p>
          </div>
          <dl class="num grid shrink-0 grid-cols-3 gap-8 md:text-right">
            <div><dt class="text-xs text-muted">Votes</dt><dd class="mt-0.5 text-lg font-semibold">{{ r.votes }}</dd></div>
            <div><dt class="text-xs text-muted">{{ t('Criteria', 'Critères') }}</dt><dd class="mt-0.5 text-lg font-semibold">{{ r.criteria }}</dd></div>
            <div><dt class="text-xs text-muted">{{ t('Eligible', 'Éligibles') }}</dt><dd class="mt-0.5 text-lg font-semibold">{{ r.eligible }}</dd></div>
          </dl>
          <Icon name="arrowRight" class="hidden shrink-0 text-muted transition group-hover:translate-x-1 group-hover:text-ink md:block" />
        </RouterLink>
      </li>
    </ul>
  </div>
</template>
