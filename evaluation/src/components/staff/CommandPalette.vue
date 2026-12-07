<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { AnimatePresence, motion } from 'motion-v'
import { api, session } from '../../lib/api'
import { navFor, settingsSections } from '../../lib/nav'
import type { Employee, Survey } from '../../lib/types'
import { t } from '../../lib/i18n'
import Icon from '../Icon.vue'
import Avatar from './Avatar.vue'
import SignTile from './SignTile.vue'

// Quick search (Ctrl K or /): people, surveys, pages and settings.
const open = defineModel<boolean>('open', { default: false })
const router = useRouter()

const q = ref('')
const cursor = ref(0)
const input = ref<HTMLInputElement | null>(null)
const list = ref<HTMLElement | null>(null)
let opener: HTMLElement | null = null

const people = ref<Employee[]>([])
const surveys = ref<Survey[]>([])
let loaded = false
async function loadIndex() {
  if (loaded) return
  loaded = true
  try {
    ;[people.value, surveys.value] = await Promise.all([api.list('employees'), api.list('surveys')])
  } catch { loaded = false }
}

watch(open, v => {
  if (v) {
    opener = document.activeElement as HTMLElement | null
    q.value = ''
    cursor.value = 0
    loadIndex()
    nextTick(() => input.value?.focus())
  } else {
    opener?.focus?.()
  }
})

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
type Hit = { to: string; label: string; meta: string; kind: 'page' | 'person' | 'survey'; icon?: string; keys?: string }

const groups = computed<{ title: string; hits: Hit[] }[]>(() => {
  const n = norm(q.value.trim())
  const pages: Hit[] = [
    ...navFor(session.role).map(i => ({ to: i.to, label: i.label, meta: t('Page', 'Page'), kind: 'page' as const, icon: i.icon })),
    ...settingsSections(session.role).map(s => ({ to: `/admin/parametres/${s.id}`, label: s.label, meta: t('Settings', 'Paramètres'), kind: 'page' as const, icon: s.icon, keys: s.keywords })),
  ]
  if (!n) return [{ title: t('Go to', 'Aller à'), hits: pages }]
  const persons = people.value.filter(e => norm(`${e.name} ${e.email} ${e.department ?? ''}`).includes(n)).slice(0, 6)
    .map(e => ({ to: `/admin/employes/${e.id}`, label: e.name, meta: e.department ?? e.email, kind: 'person' as const }))
  const polls = surveys.value.filter(s => norm(s.title).includes(n)).slice(0, 4)
    .map(s => ({ to: `/admin/sondages/${s.id}`, label: s.title, meta: t('Survey', 'Sondage'), kind: 'survey' as const, icon: 'clipboard' }))
  const pg = pages.filter(p => norm(`${p.label} ${p.keys ?? ''}`).includes(n)).slice(0, 6)
  return [
    { title: t('People', 'Personnes'), hits: persons },
    { title: t('Surveys', 'Sondages'), hits: polls },
    { title: t('Pages', 'Pages'), hits: pg },
  ].filter(g => g.hits.length)
})
const flat = computed(() => groups.value.flatMap(g => g.hits))
const indexOf = (h: Hit) => flat.value.indexOf(h)
watch(q, () => (cursor.value = 0))

function go(h: Hit) {
  open.value = false
  router.push(h.to)
}
function onKey(e: KeyboardEvent) {
  const n = flat.value.length
  if (e.key === 'ArrowDown' && n) { cursor.value = (cursor.value + 1) % n; e.preventDefault() }
  else if (e.key === 'ArrowUp' && n) { cursor.value = (cursor.value - 1 + n) % n; e.preventDefault() }
  else if (e.key === 'Enter' && flat.value[cursor.value]) { go(flat.value[cursor.value]); e.preventDefault() }
  else if (e.key === 'Escape') { open.value = false; e.preventDefault() }
  else if (e.key === 'Tab') e.preventDefault()
  nextTick(() => list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }))
}
</script>

<template>
  <Teleport to="body">
    <AnimatePresence>
      <motion.div v-if="open" key="scrim" class="fixed inset-0 z-[60] bg-brand-deep/45" aria-hidden="true"
                  :initial="{ opacity: 0 }" :animate="{ opacity: 1 }" :exit="{ opacity: 0 }" :transition="{ duration: 0.16 }"
                  @click="open = false" />
      <motion.div v-if="open" key="dialog" role="dialog" aria-modal="true" :aria-label="t('Search', 'Rechercher')"
                  class="staff fixed left-1/2 top-[12vh] z-[61] w-[min(560px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-lg bg-white text-ink shadow-[0_24px_60px_-18px_rgb(0_29_43_/_0.5)]"
                  :initial="{ opacity: 0, y: -10, scale: 0.98 }" :animate="{ opacity: 1, y: 0, scale: 1 }" :exit="{ opacity: 0, y: -6, scale: 0.99 }"
                  :transition="{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }">
        <div class="flex h-12 items-center gap-2.5 border-b border-line px-4">
          <Icon name="search" :size="17" class="text-muted" />
          <input ref="input" v-model="q" type="text" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="palette-list"
                 :aria-activedescendant="flat[cursor] ? `palette-opt-${cursor}` : undefined" autocomplete="off" spellcheck="false"
                 :placeholder="t('Search a person, a survey, a page…', 'Rechercher une personne, un sondage, une page…')"
                 class="h-full min-w-0 flex-1 bg-transparent text-sec placeholder:text-muted focus:outline-none" @keydown="onKey" />
          <button type="button" class="kbd hover:text-ink" @click="open = false">Esc</button>
        </div>

        <div id="palette-list" ref="list" role="listbox" :aria-label="t('Results', 'Résultats')" class="max-h-[min(420px,60vh)] overflow-y-auto p-1.5">
          <section v-for="g in groups" :key="g.title" class="py-1">
            <p class="px-2.5 pb-1 pt-1.5 text-meta font-semibold text-muted">{{ g.title }}</p>
            <div v-for="h in g.hits" :id="`palette-opt-${indexOf(h)}`" :key="h.to + h.label" role="option" :aria-selected="indexOf(h) === cursor"
                 class="flex h-10 cursor-pointer items-center gap-3 rounded-md px-2.5 transition-colors duration-100"
                 :class="indexOf(h) === cursor ? 'bg-brand-soft text-brand-deep' : ''"
                 @mousedown.prevent="go(h)" @mousemove="cursor = indexOf(h)">
              <Avatar v-if="h.kind === 'person'" :name="h.label" size="sm" />
              <SignTile v-else :icon="h.icon ?? 'arrowRight'" :tone="indexOf(h) === cursor ? 'blue' : 'soft'" size="sm" />
              <span class="min-w-0 flex-1 truncate font-semibold">{{ h.label }}</span>
              <span class="max-w-[40%] truncate text-meta text-muted">{{ h.meta }}</span>
            </div>
          </section>
          <p v-if="!flat.length" class="px-3 py-8 text-center text-body text-muted">{{ t('No results for “{q}”', 'Aucun résultat pour « {q} »', { q: q.trim() }) }}</p>
        </div>

        <footer class="flex items-center gap-4 border-t border-line bg-subtle px-4 py-2 text-meta text-muted" aria-hidden="true">
          <span class="inline-flex items-center gap-1.5"><span class="kbd">↑</span><span class="kbd">↓</span>{{ t('move', 'naviguer') }}</span>
          <span class="inline-flex items-center gap-1.5"><span class="kbd">↵</span>{{ t('open', 'ouvrir') }}</span>
          <span class="inline-flex items-center gap-1.5"><span class="kbd">Esc</span>{{ t('close', 'fermer') }}</span>
        </footer>
      </motion.div>
    </AnimatePresence>
  </Teleport>
</template>
