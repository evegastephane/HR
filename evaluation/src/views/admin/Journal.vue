<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '../../lib/api'
import type { AuditEntry } from '../../lib/types'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import Icon from '../../components/Icon.vue'
import { locale, t } from '../../lib/i18n'

const entries = ref<AuditEntry[]>([])
const loading = ref(true)
const filter = ref('')
const error = ref('')
async function load() {
  try {
    entries.value = (await api.list('audit_log')).sort((a, b) => b.at.localeCompare(a.at))
    error.value = ''
  } catch (e: any) {
    error.value = e?.message || t('Network error.', 'Erreur réseau.')
  } finally {
    loading.value = false
  }
}
onMounted(load)

const ENTITY = computed<Record<string, [string, string]>>(() => ({
  employees: [t('Employee', 'Employé'), t('Employees', 'Employés')], surveys: [t('Survey', 'Sondage'), t('Surveys', 'Sondages')],
  criteria: [t('Criterion', 'Critère'), t('Criteria', 'Critères')], staff: [t('Access', 'Accès'), t('Access', 'Accès')],
  votes: [t('Vote', 'Vote'), t('Votes', 'Votes')], settings: [t('Setting', 'Paramètre'), t('Settings', 'Paramètres')],
  photos: [t('Photo', 'Photo'), t('Photos', 'Photos')],
}))
const ACTION = computed<Record<string, [string, string]>>(() => ({
  insert: [t('Added', 'Ajout'), 'bg-ok-soft text-ok'], update: [t('Edited', 'Modification'), 'bg-brand-soft text-brand'], delete: [t('Deleted', 'Suppression'), 'bg-bad-soft text-bad'],
}))
function describe(e: AuditEntry) {
  const d = e.details ?? {}
  if (e.entity === 'votes') return t('Vote reset', 'Vote réinitialisé')
  return String(d.name ?? d.title ?? d.label ?? d.email ?? d.key ?? '')
}
const list = computed(() => entries.value.filter(e => !filter.value || e.entity === filter.value).slice(0, 300))
</script>

<template>
  <div>
    <PageHeader :title="t('Activity log', 'Journal')" icon="list" :description="t('Every change, with who and when, recorded automatically.', 'Chaque modification, avec qui et quand, enregistrée automatiquement.')">
      <select v-model="filter" class="field w-auto" :aria-label="t('Filter', 'Filtrer')">
        <option value="">{{ t('Everything', 'Tout') }}</option>
        <option v-for="(v, k) in ENTITY" :key="k" :value="k">{{ v[1] }}</option>
      </select>
    </PageHeader>
    <section class="panel mt-5 overflow-hidden">
      <StateError v-if="error" class="m-4" :message="error" @retry="load" />
      <div v-else-if="loading" class="space-y-2 p-4" aria-busy="true"><div v-for="n in 6" :key="n" class="skel h-9" /></div>
      <div v-else class="overflow-x-auto">
        <table class="table-x">
          <thead><tr><th>{{ t('When', 'Quand') }}</th><th>{{ t('Who', 'Qui') }}</th><th>Action</th><th>{{ t('Item', 'Élément') }}</th></tr></thead>
          <tbody>
            <tr v-for="e in list" :key="e.id" class="hover:bg-subtle">
              <td class="fig whitespace-nowrap text-meta text-muted">{{ new Date(e.at).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) }}</td>
              <td class="max-w-[14rem] truncate text-muted">{{ e.actor ?? t('system', 'système') }}</td>
              <td class="whitespace-nowrap">
                <span class="pill" :class="ACTION[e.action]?.[1] ?? 'bg-subtle text-muted'">{{ ACTION[e.action]?.[0] ?? e.action }}</span>
                <span class="ml-1.5 text-meta text-muted">{{ ENTITY[e.entity]?.[0] ?? e.entity }}</span>
              </td>
              <td class="font-semibold">{{ describe(e) }}</td>
            </tr>
            <tr v-if="!list.length">
              <td colspan="4" class="py-10 text-center text-muted"><Icon name="list" :size="18" class="mx-auto mb-1.5 text-field" />{{ t('Nothing recorded yet.', 'Rien d’enregistré pour l’instant.') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="entries.length > 300" class="border-t border-line bg-subtle px-4 py-2.5 text-meta text-muted">{{ t('The 300 most recent entries.', 'Les 300 entrées les plus récentes.') }}</p>
    </section>
  </div>
</template>
