<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '../../lib/api'
import type { AuditEntry } from '../../lib/types'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'

const entries = ref<AuditEntry[]>([])
const loading = ref(true)
const filter = ref('')
const error = ref('')
async function load() {
  try {
    entries.value = (await api.list('audit_log')).sort((a, b) => b.at.localeCompare(a.at))
    error.value = ''
  } catch (e: any) {
    error.value = e?.message || 'Erreur réseau.'
  } finally {
    loading.value = false
  }
}
onMounted(load)

const ENTITY: Record<string, string> = {
  employees: 'Employé', surveys: 'Sondage', criteria: 'Critère', staff: 'Accès', votes: 'Vote', settings: 'Paramètre',
}
const ACTION: Record<string, [string, string]> = {
  insert: ['Ajout', 'bg-ok/15 text-ok-ink'], update: ['Modification', 'bg-violet/15 text-violet-ink'], delete: ['Suppression', 'bg-bad/12 text-bad'],
}
function describe(e: AuditEntry) {
  const d = e.details ?? {}
  if (e.entity === 'votes') return 'Vote réinitialisé'
  return String(d.name ?? d.title ?? d.label ?? d.email ?? d.key ?? '')
}
const list = computed(() => entries.value.filter(e => !filter.value || e.entity === filter.value).slice(0, 300))
</script>

<template>
  <div>
    <PageHeader title="Journal" description="Toutes les modifications, enregistrées automatiquement par la base.">
      <select v-model="filter" class="field w-auto" aria-label="Filtrer">
        <option value="">Tout</option>
        <option v-for="(v, k) in ENTITY" :key="k" :value="k">{{ v }}s</option>
      </select>
    </PageHeader>
    <section class="panel mt-6 overflow-x-auto">
      <StateError v-if="error" class="m-4" :message="error" @retry="load" />
      <div v-else-if="loading" class="h-40 animate-pulse bg-paper" />
      <table v-else class="table-x">
        <thead><tr><th>Quand</th><th>Qui</th><th>Action</th><th>Élément</th></tr></thead>
        <tbody>
          <tr v-for="e in list" :key="e.id">
            <td class="num whitespace-nowrap text-xs text-muted">{{ new Date(e.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) }}</td>
            <td class="text-muted">{{ e.actor ?? 'système' }}</td>
            <td class="whitespace-nowrap"><span class="inline-flex h-6 items-center rounded-full px-2 text-xs font-medium" :class="ACTION[e.action]?.[1]">{{ ACTION[e.action]?.[0] ?? e.action }}</span>
              <span class="ml-1.5 text-xs text-muted">{{ ENTITY[e.entity] ?? e.entity }}</span></td>
            <td class="font-medium">{{ describe(e) }}</td>
          </tr>
          <tr v-if="!list.length"><td colspan="4" class="py-10 text-center text-muted">Rien à afficher pour l’instant.</td></tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
