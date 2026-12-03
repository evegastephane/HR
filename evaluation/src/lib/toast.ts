import { ref } from 'vue'
import { t } from './i18n'

export const toasts = ref<{ id: number; text: string; tone: 'ok' | 'bad' }[]>([])
let n = 0

export function toast(text: string, tone: 'ok' | 'bad' = 'ok') {
  const id = ++n
  toasts.value.push({ id, text, tone })
  setTimeout(() => (toasts.value = toasts.value.filter(t => t.id !== id)), tone === 'bad' ? 6000 : 3200)
}

/** Run a write, toast the outcome, return true on success. */
export async function attempt(fn: () => Promise<unknown>, ok?: string) {
  try {
    await fn()
    if (ok) toast(ok)
    return true
  } catch (e: any) {
    toast(e?.message || t('The operation failed.', 'L’opération a échoué.'), 'bad')
    return false
  }
}
