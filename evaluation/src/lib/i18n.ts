import { ref, watchEffect } from 'vue'

// Two languages, English by default. Each call carries both texts: t('Back', 'Retour').
export type Lang = 'en' | 'fr'

const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('lang') : null
export const lang = ref<Lang>(saved === 'fr' ? 'fr' : 'en')

watchEffect(() => {
  try { localStorage.setItem('lang', lang.value) } catch { /* private mode */ }
  if (typeof document !== 'undefined') document.documentElement.lang = lang.value
})

/** Pick the text for the current language; {name} placeholders are filled from vars. */
export function t(en: string, fr: string, vars?: Record<string, string | number>) {
  // French punctuation keeps a no-break space so "?", "!", ":" never wrap alone
  let s = lang.value === 'fr' ? fr.replace(/ ([?!:;»])/g, ' $1').replace(/« /g, '« ') : en
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]))
  return s
}

/** Locale for dates and numbers. */
export const locale = () => (lang.value === 'fr' ? 'fr-FR' : 'en-GB')

/** Plural "s" for the current language: French keeps 0 singular, English does not. */
export const pl = (n: number) => (lang.value === 'fr' ? (n > 1 ? 's' : '') : (n === 1 ? '' : 's'))

export function toggleLang() {
  lang.value = lang.value === 'en' ? 'fr' : 'en'
}
