<script setup lang="ts">
import { computed } from 'vue'
import { isAnnual } from '../../lib/annual'
import { fmtDate, surveyStatus } from '../../lib/status'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import ActionButton from '../../components/staff/ActionButton.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import SignTile from '../../components/staff/SignTile.vue'
import StatusPill from '../../components/staff/StatusPill.vue'
import { pl, t } from '../../lib/i18n'

const { data, loading, error, reload } = useSnapshot()

const rows = computed(() => data.value.surveys.map(s => {
  const votes = data.value.votes.filter(v => v.survey_id === s.id).length
  const excluded = data.value.exclusions.filter(x => x.survey_id === s.id).length
  const annual = isAnnual(s)
  return {
    s, votes, annual,
    status: surveyStatus(s),
    criteria: data.value.criteria.filter(c => c.survey_id === s.id).length,
    // annual: how many nominations HR made; quarterly: how many people can be voted for
    people: annual ? data.value.nominees.filter(n => n.survey_id === s.id).length : data.value.employees.filter(e => e.active).length - excluded,
  }
}))
</script>

<template>
  <div>
    <PageHeader :title="t('Surveys', 'Sondages')" icon="clipboard"
                :description="t('One survey is open at a time. {n} in total.', 'Un seul sondage ouvert à la fois. {n} au total.', { n: data.surveys.length })">
      <ActionButton to="/admin/sondages/nouveau" icon="plus">{{ t('New survey', 'Nouveau sondage') }}</ActionButton>
    </PageHeader>

    <StateError v-if="error" class="mt-5" :message="error" @retry="reload" />
    <div v-else-if="loading" class="skel mt-5 h-56" aria-busy="true" />

    <!-- first run -->
    <section v-else-if="!rows.length" class="panel mt-5 flex flex-col items-start gap-4 p-5 sm:flex-row sm:items-center">
      <SignTile icon="clipboard" tone="yellow" size="md" />
      <div class="min-w-0 flex-1">
        <h2 class="h-sec">{{ t('Create your first survey', 'Créez votre premier sondage') }}</h2>
        <p class="mt-0.5 text-body text-muted">{{ t('Quarterly with scored criteria, or annual with award categories and nominees: four steps either way.', 'Trimestriel avec des critères notés, ou annuel avec des catégories de prix et des nommés : quatre étapes dans les deux cas.') }}</p>
      </div>
    </section>

    <!-- history -->
    <section v-else class="panel mt-5 overflow-hidden">
      <div class="panel-head">
        <h2 class="h-sec">{{ t('History', 'Historique') }}</h2>
        <span class="text-meta text-muted">{{ t('Most recent first', 'Du plus récent au plus ancien') }}</span>
      </div>
      <ul class="divide-y divide-line">
        <li v-for="r in rows" :key="r.s.id">
          <RouterLink :to="`/admin/sondages/${r.s.id}`" class="group flex flex-col gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-subtle md:flex-row md:items-center md:gap-6">
            <div class="flex min-w-0 flex-1 items-start gap-3">
              <SignTile :icon="r.annual ? 'trophy' : 'clipboard'" :tone="r.status === 'open' ? 'blue' : 'soft'" />
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h3 class="truncate text-sec font-semibold group-hover:text-brand">{{ r.s.title }}</h3>
                  <StatusPill :status="r.status" />
                  <span v-if="r.votes" class="inline-flex items-center gap-1 text-meta font-semibold text-muted"
                        :title="t('A survey that has received votes can no longer be edited', 'Un sondage qui a reçu des votes ne peut plus être modifié')">
                    <Icon name="lock" :size="12" />{{ t('Locked', 'Verrouillé') }}
                  </span>
                </div>
                <p class="mt-0.5 text-meta text-muted">
                  <span class="font-semibold">{{ r.annual ? t('Annual', 'Annuel') : t('Quarterly', 'Trimestriel') }}</span> ·
                  {{ fmtDate(r.s.starts_at ?? r.s.created_at) }} –
                  <template v-if="r.s.closed_at || r.s.ends_at">{{ fmtDate(r.s.closed_at ?? r.s.ends_at) }}</template>
                  <template v-else>{{ t('no end date', 'sans date de fin') }}</template>
                </p>
              </div>
            </div>
            <dl class="grid shrink-0 grid-cols-3 gap-6 pl-10 md:pl-0 md:text-right">
              <div><dt class="text-meta text-muted">Votes</dt><dd class="fig font-semibold">{{ r.votes }}</dd></div>
              <div><dt class="text-meta text-muted">{{ r.annual ? t('Categories', 'Catégories') : t('Criteria', 'Critères') }}</dt><dd class="fig font-semibold">{{ r.criteria }}</dd></div>
              <div><dt class="text-meta text-muted">{{ r.annual ? t('Nominations', 'Nominations') : t('Eligible', 'Éligibles') }}</dt><dd class="fig font-semibold">{{ r.people }}</dd></div>
            </dl>
            <Icon name="chevron" :size="16" class="hidden shrink-0 text-muted transition-transform duration-200 ease-out-expo group-hover:translate-x-0.5 group-hover:text-brand md:block" />
          </RouterLink>
        </li>
      </ul>
      <p class="border-t border-line bg-subtle px-4 py-2.5 text-meta text-muted">
        {{ t('{n} survey{s} · a survey locks at its first vote: after that, only the closing time can change.', '{n} sondage{s} · un sondage se verrouille au premier vote : ensuite, seule l’heure de clôture peut changer.', { n: rows.length, s: pl(rows.length) }) }}
      </p>
    </section>
  </div>
</template>
