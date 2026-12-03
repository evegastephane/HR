<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, downloadCsv, firebaseProject, loadSnapshot } from '../../lib/api'
import { attempt } from '../../lib/toast'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import { t } from '../../lib/i18n'

const counts = ref<[string, string, number][]>([])
const error = ref('')
async function loadCounts() {
  try {
    const s = await loadSnapshot()
    counts.value = [['Employees', 'Employés', s.employees.length], ['Surveys', 'Sondages', s.surveys.length], ['Criteria', 'Critères', s.criteria.length], ['Votes', 'Votes', s.votes.length], ['Scores', 'Notes', s.scores.length]]
    error.value = ''
  } catch (e: any) {
    error.value = e?.message || t('Network error.', 'Erreur réseau.')
  }
}
onMounted(loadCounts)

async function exportAll() {
  await attempt(async () => {
    const s = await loadSnapshot()
    const emp = new Map(s.employees.map(e => [e.id, e]))
    const crit = new Map(s.criteria.map(c => [c.id, c.label]))
    const surv = new Map(s.surveys.map(x => [x.id, x.title]))
    const vote = new Map(s.votes.map(v => [v.id, v]))
    downloadCsv(t('all-scores.csv', 'toutes-les-notes.csv'), [
      [t('Survey', 'Sondage'), 'Date', t('Voter', 'Votant'), t('Rated', 'Évalué'), t('Criterion', 'Critère'), t('Score (1 to 5)', 'Note (1 à 5)')],
      ...s.scores.flatMap(sc => {
        const v = vote.get(sc.vote_id)
        if (!v) return []
        return [[surv.get(v.survey_id) ?? '', v.created_at, emp.get(v.voter_employee_id)?.name ?? '', emp.get(v.target_employee_id)?.name ?? '', crit.get(sc.criterion_id) ?? '', sc.stars]]
      }),
    ])
  }, t('Export downloaded', 'Export téléchargé'))
}
const backend = () => (api.demo ? t('Local demo (browser)', 'Démo locale (navigateur)') : `Firebase · ${firebaseProject}`)
</script>

<template>
  <div>
    <PageHeader :title="t('Settings', 'Paramètres')" :description="t('Database connection and score backup.', 'Connexion à la base de données et sauvegarde des notes.')" />
    <StateError v-if="error" class="mt-6" :message="error" @retry="loadCounts" />

    <section class="panel mt-6 p-5">
      <h2 class="h-sec">{{ t('Database', 'Base de données') }}</h2>
      <dl class="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[160px_1fr]">
        <dt class="text-muted">{{ t('Connection', 'Connexion') }}</dt><dd class="truncate font-semibold">{{ backend() }}</dd>
        <template v-for="c in counts" :key="c[0]"><dt class="text-muted">{{ t(c[0], c[1]) }}</dt><dd class="num font-semibold">{{ c[2] }}</dd></template>
      </dl>
      <p v-if="api.demo" class="mt-4 rounded-xl bg-momo/20 p-3.5 text-sm">
        {{ t('Data is stored in this browser only. Add the', 'Les données sont stockées dans ce navigateur uniquement. Ajoutez les variables') }} <code>VITE_FIREBASE_…</code> {{ t('variables (see README) to go to production.', '(voir README) pour passer en production.') }}
      </p>
    </section>

    <section class="panel mt-6 p-5">
      <h2 class="h-sec">{{ t('Backup', 'Sauvegarde') }}</h2>
      <p class="mt-1 text-sm text-muted">{{ t('Every score from every survey, one row per rated criterion.', 'Toutes les notes de tous les sondages, une ligne par critère noté.') }}</p>
      <button class="btn-quiet mt-4" @click="exportAll"><Icon name="download" :size="15" />{{ t('Export everything (CSV)', 'Exporter tout (CSV)') }}</button>
    </section>
  </div>
</template>
