<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, downloadCsv, loadSnapshot } from '../../lib/api'
import { attempt } from '../../lib/toast'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'

const counts = ref<Record<string, number>>({})
const error = ref('')
async function loadCounts() {
  try {
    const s = await loadSnapshot()
    counts.value = { Employés: s.employees.length, Sondages: s.surveys.length, Critères: s.criteria.length, Votes: s.votes.length, Notes: s.scores.length }
    error.value = ''
  } catch (e: any) {
    error.value = e?.message || 'Erreur réseau.'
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
    downloadCsv('toutes-les-notes.csv', [
      ['Sondage', 'Date', 'Votant', 'Évalué', 'Critère', 'Note (1 à 5)'],
      ...s.scores.flatMap(sc => {
        const v = vote.get(sc.vote_id)
        if (!v) return []
        return [[surv.get(v.survey_id) ?? '', v.created_at, emp.get(v.voter_employee_id)?.name ?? '', emp.get(v.target_employee_id)?.name ?? '', crit.get(sc.criterion_id) ?? '', sc.stars]]
      }),
    ])
  }, 'Export téléchargé')
}
const backend = api.demo ? 'Démo locale (navigateur)' : (import.meta.env.VITE_SUPABASE_URL as string)
</script>

<template>
  <div>
    <PageHeader title="Paramètres" description="Connexion à la base de données et sauvegarde des notes." />
    <StateError v-if="error" class="mt-6" :message="error" @retry="loadCounts" />

    <section class="panel mt-6 p-5">
      <h2 class="h-sec">Base de données</h2>
      <dl class="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[160px_1fr]">
        <dt class="text-muted">Connexion</dt><dd class="truncate font-semibold">{{ backend }}</dd>
        <template v-for="(n, k) in counts" :key="k"><dt class="text-muted">{{ k }}</dt><dd class="num font-semibold">{{ n }}</dd></template>
      </dl>
      <p v-if="api.demo" class="mt-4 rounded-xl bg-momo/20 p-3.5 text-sm">
        Les données sont stockées dans ce navigateur uniquement. Ajoutez <code>VITE_SUPABASE_URL</code> et <code>VITE_SUPABASE_ANON_KEY</code> (voir README) pour passer en production.
      </p>
    </section>

    <section class="panel mt-6 p-5">
      <h2 class="h-sec">Sauvegarde</h2>
      <p class="mt-1 text-sm text-muted">Toutes les notes de tous les sondages, une ligne par critère noté.</p>
      <button class="btn-quiet mt-4" @click="exportAll"><Icon name="download" :size="15" />Exporter tout (CSV)</button>
    </section>
  </div>
</template>
