<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api, downloadCsv, pts, timeAgo } from '../../lib/api'
import { attempt } from '../../lib/toast'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import Avatar from '../../components/staff/Avatar.vue'
import { locale, t } from '../../lib/i18n'

const { data, loading, error, reload } = useSnapshot()
const surveyId = ref('')
const q = ref('')
watch(() => data.value.surveys, s => { if (!surveyId.value && s.length) surveyId.value = (s.find(x => x.active) ?? s[0]).id })

const names = computed(() => new Map(data.value.employees.map(e => [e.id, e])))
const rows = computed(() => {
  const n = q.value.trim().toLowerCase()
  return data.value.votes.filter(v => v.survey_id === surveyId.value).map(v => {
    const sc = data.value.scores.filter(s => s.vote_id === v.id)
    return {
      ...v,
      voter: names.value.get(v.voter_employee_id)?.name ?? '—',
      target: names.value.get(v.target_employee_id)?.name ?? '—',
      points: sc.reduce((a, s) => a + s.stars, 0),
    }
  }).filter(r => !n || `${r.voter} ${r.target}`.toLowerCase().includes(n))
})
const voted = computed(() => new Set(data.value.votes.filter(v => v.survey_id === surveyId.value).map(v => v.voter_employee_id)))
const missing = computed(() => data.value.employees.filter(e => e.active && !voted.value.has(e.id)))
const showMissing = ref(useRoute().query.vue === 'manquants')

async function reset(id: string, voter: string) {
  if (!confirm(t('Delete {v}’s vote?\n\nTheir scores will be removed from the ranking and they can vote again with the same link.',
    'Supprimer le vote de {v} ?\n\nSes notes seront retirées du classement et il pourra revoter avec le même lien.', { v: voter }))) return
  if (await attempt(() => api.remove('votes', { id }), t('{v}’s vote deleted: they can vote again', 'Vote de {v} supprimé : il peut revoter', { v: voter }))) reload()
}
function exportMissing() {
  downloadCsv(t('not-voted-yet.csv', 'pas-encore-vote.csv'), [[t('Name', 'Nom'), 'Email', t('Department', 'Service')], ...missing.value.map(e => [e.name, e.email, e.department ?? ''])])
}
</script>

<template>
  <div>
    <PageHeader title="Votes" :description="t('{a} voted · {b} not yet', '{a} ont voté · {b} pas encore', { a: voted.size, b: missing.length })">
      <select v-model="surveyId" class="field w-auto max-w-[16rem]" :aria-label="t('Survey', 'Sondage')">
        <option v-for="s in data.surveys" :key="s.id" :value="s.id">{{ s.title }}</option>
      </select>
    </PageHeader>

    <section class="panel mt-6 overflow-hidden">
      <div class="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <div class="inline-flex rounded-lg bg-paper p-1" role="tablist" :aria-label="t('View', 'Affichage')">
          <button role="tab" :aria-selected="!showMissing" class="h-7 rounded-md px-3 text-[0.8125rem] font-medium transition"
                  :class="!showMissing ? 'bg-white text-ink shadow-[0_1px_2px_rgb(13_27_42_/_0.12)]' : 'text-muted hover:text-ink'" @click="showMissing = false">{{ t('Votes', 'Votes') }} <span class="num text-muted">{{ voted.size }}</span></button>
          <button role="tab" :aria-selected="showMissing" class="h-7 rounded-md px-3 text-[0.8125rem] font-medium transition"
                  :class="showMissing ? 'bg-white text-ink shadow-[0_1px_2px_rgb(13_27_42_/_0.12)]' : 'text-muted hover:text-ink'" @click="showMissing = true">{{ t('Not voted yet', 'Pas encore voté') }} <span class="num text-muted">{{ missing.length }}</span></button>
        </div>
        <div v-if="!showMissing" class="relative ml-auto w-full max-w-xs">
          <Icon name="search" :size="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input v-model="q" type="search" class="field pl-9" :placeholder="t('Voter or person rated', 'Votant ou personne évaluée')" :aria-label="t('Filter votes', 'Filtrer les votes')" />
        </div>
        <button v-else class="btn-quiet ml-auto" :disabled="!missing.length" @click="exportMissing"><Icon name="download" :size="15" />{{ t('Export', 'Exporter') }}</button>
      </div>

      <StateError v-if="error" class="m-4" :message="error" @retry="reload" />
      <div v-else-if="loading" class="h-48 animate-pulse bg-paper" />

      <div v-else-if="showMissing">
        <ul class="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
          <li v-for="e in missing" :key="e.id" class="flex items-center gap-3 border-line px-5 py-3 sm:border-b">
            <Avatar :name="e.name" size="sm" />
            <span class="min-w-0"><span class="block truncate text-sm font-medium">{{ e.name }}</span><span class="block truncate text-xs text-muted">{{ e.email }}</span></span>
          </li>
          <li v-if="!missing.length" class="px-5 py-8 text-sm text-muted">{{ t('Everyone has voted.', 'Tout le monde a voté.') }}</li>
        </ul>
      </div>

      <div v-else class="overflow-x-auto">
        <table class="table-x">
          <thead><tr><th>{{ t('Voter', 'Votant') }}</th><th>{{ t('Rated', 'A évalué') }}</th><th class="text-right">{{ t('Points given', 'Points donnés') }}</th><th class="text-right">{{ t('When', 'Quand') }}</th><th class="text-right"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            <tr v-for="r in rows" :key="r.id" class="transition-colors hover:bg-subtle">
              <td><span class="flex items-center gap-2.5 font-medium"><Avatar :name="r.voter" size="sm" /><span class="truncate">{{ r.voter }}</span></span></td>
              <td><RouterLink :to="`/admin/employes/${r.target_employee_id}`" class="hover:text-navy">{{ r.target }}</RouterLink></td>
              <td class="num text-right">{{ pts(r.points) }}</td>
              <td class="whitespace-nowrap text-right text-xs text-muted"><time :datetime="r.created_at" :title="new Date(r.created_at).toLocaleString(locale())">{{ timeAgo(r.created_at) }}</time></td>
              <td class="text-right">
                <button class="btn-quiet h-8 px-2.5 text-[0.8125rem] hover:border-bad/40 hover:text-bad" :aria-label="t('Delete {v}’s vote so they can vote again', 'Supprimer le vote de {v} pour qu’il revote', { v: r.voter })" @click="reset(r.id, r.voter)">
                  <Icon name="rotate" :size="14" />{{ t('Delete vote', 'Supprimer le vote') }}
                </button>
              </td>
            </tr>
            <tr v-if="!rows.length"><td colspan="5" class="py-10 text-center text-muted">{{ t('No votes.', 'Aucun vote.') }}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
