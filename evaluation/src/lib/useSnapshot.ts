import { onMounted, ref, shallowRef } from 'vue'
import { loadSnapshot, type Snapshot } from './api'
import { t } from './i18n'

const empty: Snapshot = { employees: [], surveys: [], criteria: [], votes: [], scores: [], exclusions: [], nominees: [] }

export function useSnapshot() {
  const data = shallowRef<Snapshot>(empty)
  const loading = ref(true)
  const error = ref('')
  async function reload() {
    try {
      data.value = await loadSnapshot()
      error.value = ''
    } catch (e: any) {
      error.value = e?.message || t('Could not load the data.', 'Chargement impossible.')
    } finally {
      loading.value = false
    }
  }
  onMounted(reload)
  return { data, loading, error, reload }
}
