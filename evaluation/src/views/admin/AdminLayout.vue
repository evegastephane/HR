<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, session } from '../../lib/api'
import { resetDemo } from '../../lib/demo'
import { toasts } from '../../lib/toast'
import type { Employee, Survey } from '../../lib/types'
import Icon from '../../components/Icon.vue'
import Avatar from '../../components/staff/Avatar.vue'
import LangToggle from '../../components/LangToggle.vue'
import { t } from '../../lib/i18n'

const route = useRoute()
const router = useRouter()
const drawer = ref(false)
watch(() => route.fullPath, () => { drawer.value = false; closeSearch() })

type Item = { to: string; label: string; icon: string; exact?: boolean }
const groups = computed<{ label: string; items: Item[] }[]>(() => [
  { label: t('Overview', 'Pilotage'), items: [
    { to: '/admin', label: t('Home', 'Accueil'), icon: 'home', exact: true },
    { to: '/admin/classement', label: t('Ranking', 'Classement'), icon: 'trophy' },
    { to: '/admin/votes', label: 'Votes', icon: 'vote' },
  ] },
  { label: t('Manage', 'Gestion'), items: [
    { to: '/admin/sondages', label: t('Surveys', 'Sondages'), icon: 'clipboard' },
    { to: '/admin/employes', label: t('Employees', 'Employés'), icon: 'users' },
  ] },
  { label: t('Administration', 'Administration'), items: [
    { to: '/admin/acces', label: t('Access', 'Accès'), icon: 'key' },
    ...(session.role === 'it' ? [
      { to: '/admin/journal', label: t('Activity log', 'Journal'), icon: 'list' },
      { to: '/admin/parametres', label: t('Settings', 'Paramètres'), icon: 'settings' },
    ] : []),
  ] },
])
const isActive = (item: Item) => (item.exact ? route.path === item.to : route.path.startsWith(item.to))

async function logout() {
  await api.signOut()
  session.role = null
  router.replace('/admin/connexion')
}
function restartDemo() {
  resetDemo()
  location.reload()
}

// ---------- quick search (Ctrl+K or /) ----------
const searchEl = ref<HTMLInputElement | null>(null)
const q = ref('')
const searchOpen = ref(false)
const cursor = ref(0)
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
type Hit = { to: string; label: string; meta: string; kind: 'page' | 'person' | 'survey'; icon?: string }
const hits = computed<Hit[]>(() => {
  const n = q.value.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  if (!n) return []
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const pages = groups.value.flatMap(g => g.items).filter(i => norm(i.label).includes(n))
    .map(i => ({ to: i.to, label: i.label, meta: t('Page', 'Page'), kind: 'page' as const, icon: i.icon }))
  const persons = people.value.filter(e => norm(`${e.name} ${e.email} ${e.department ?? ''}`).includes(n)).slice(0, 6)
    .map(e => ({ to: `/admin/employes/${e.id}`, label: e.name, meta: e.department ?? e.email, kind: 'person' as const }))
  const polls = surveys.value.filter(s => norm(s.title).includes(n)).slice(0, 3)
    .map(s => ({ to: `/admin/sondages/${s.id}`, label: s.title, meta: t('Survey', 'Sondage'), kind: 'survey' as const, icon: 'clipboard' }))
  return [...persons, ...polls, ...pages].slice(0, 9)
})
watch(q, () => (cursor.value = 0))
function openSearch() {
  searchOpen.value = true
  loadIndex()
}
function closeSearch() {
  searchOpen.value = false
  q.value = ''
}
function go(h: Hit) {
  router.push(h.to)
  closeSearch()
  searchEl.value?.blur()
}
function onSearchKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') { cursor.value = Math.min(cursor.value + 1, hits.value.length - 1); e.preventDefault() }
  if (e.key === 'ArrowUp') { cursor.value = Math.max(cursor.value - 1, 0); e.preventDefault() }
  if (e.key === 'Enter' && hits.value[cursor.value]) go(hits.value[cursor.value])
  if (e.key === 'Escape') { closeSearch(); searchEl.value?.blur() }
}
function onGlobalKey(e: KeyboardEvent) {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName)
  if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
    e.preventDefault()
    nextTick(() => searchEl.value?.focus())
  }
}
onMounted(() => window.addEventListener('keydown', onGlobalKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKey))
</script>

<template>
  <div class="staff min-h-dvh bg-paper text-ink lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
    <!-- sidebar -->
    <aside class="fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-line bg-white transition-transform duration-300 ease-out-expo
                  lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0"
           :class="drawer ? 'translate-x-0 shadow-[0_20px_60px_-15px_rgb(13_27_42_/_0.35)]' : '-translate-x-full'">
      <RouterLink to="/admin" class="flex h-14 shrink-0 items-center gap-2.5 px-4" :aria-label="t('MoMo HR, home', 'MoMo HR, accueil')">
        <img src="/img/momo-icon.png" alt="" width="32" height="32" class="size-8 shrink-0" />
        <span class="leading-tight">
          <span class="block font-sans text-base font-extrabold tracking-[-0.01em]">MoMo HR</span>
          <span class="block text-xs text-muted">{{ t('Evaluations', 'Évaluations') }}</span>
        </span>
      </RouterLink>

      <nav class="flex-1 overflow-y-auto px-3 pb-4" aria-label="Navigation">
        <div v-for="g in groups" :key="g.label" class="mt-4 first:mt-2">
          <p class="px-2.5 pb-1 text-xs font-medium text-muted">{{ g.label }}</p>
          <RouterLink v-for="item in g.items" :key="item.to" :to="item.to"
                      class="flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors"
                      :class="isActive(item) ? 'bg-wash text-navy' : 'text-[#3a4654] hover:bg-subtle hover:text-ink'"
                      :aria-current="isActive(item) ? 'page' : undefined">
            <Icon :name="item.icon" :size="17" />{{ item.label }}
          </RouterLink>
        </div>
      </nav>

      <div class="border-t border-line p-3">
        <a href="/" target="_blank" class="mb-2 flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-[#3a4654] hover:bg-subtle lg:hidden">
          <Icon name="external" :size="17" />{{ t('Voting page', 'Page de vote') }}
        </a>
        <div class="flex items-center gap-2.5 px-1.5 py-1">
          <Avatar :name="session.email ?? '?'" size="sm" />
          <div class="min-w-0 flex-1">
            <p class="truncate text-[0.8125rem] font-medium" :title="session.email ?? ''">{{ session.email }}</p>
            <p class="text-xs text-muted">{{ session.role === 'it' ? t('IT admin', 'Admin IT') : t('Human resources', 'Ressources humaines') }}</p>
          </div>
          <button class="btn-icon" :aria-label="t('Sign out', 'Se déconnecter')" :title="t('Sign out', 'Se déconnecter')" @click="logout"><Icon name="logout" :size="17" /></button>
        </div>
      </div>
    </aside>
    <div v-if="drawer" class="fixed inset-0 z-30 bg-ink/30 lg:hidden" @click="drawer = false" />

    <div class="flex min-w-0 flex-col">
      <!-- demo data banner -->
      <div v-if="api.demo" class="flex items-center justify-center gap-2 bg-ink px-4 py-1.5 text-center text-xs font-medium text-white">
        <span><strong class="font-semibold">{{ t('Demo mode', 'Mode démo') }}</strong><span class="hidden sm:inline"> · {{ t('sample data stored in this browser', 'données d’exemple stockées dans ce navigateur') }}</span></span>
        <button class="font-semibold underline underline-offset-2 hover:no-underline" @click="restartDemo">{{ t('Reset', 'Réinitialiser') }}</button>
      </div>

      <!-- top bar -->
      <header class="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-line bg-white px-4 sm:px-6 lg:px-8">
        <button class="btn-icon -ml-1 lg:hidden" :aria-expanded="drawer" :aria-label="t('Open menu', 'Ouvrir le menu')" @click="drawer = !drawer"><Icon name="menu" :size="20" /></button>

        <div class="relative w-full max-w-md">
          <Icon name="search" :size="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input ref="searchEl" v-model="q" type="search" role="combobox" :aria-label="t('Search', 'Rechercher')" aria-autocomplete="list"
                 :aria-expanded="searchOpen && !!hits.length" aria-controls="search-results"
                 :placeholder="t('Search for a person…', 'Rechercher une personne…')" autocomplete="off"
                 class="h-9 w-full rounded-lg border border-transparent bg-paper pl-9 pr-14 text-sm placeholder:text-muted transition focus:border-navy focus:bg-white focus:outline-none focus:ring-3 focus:ring-navy/15"
                 @focus="openSearch" @blur="searchOpen = false" @keydown="onSearchKey" />
          <span class="kbd pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 sm:inline-flex">Ctrl K</span>

          <ul v-if="searchOpen && q.trim()" id="search-results" role="listbox"
              class="absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-96 overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-[0_16px_40px_-12px_rgb(13_27_42_/_0.25)]">
            <li v-for="(h, i) in hits" :key="h.to + h.label" role="option" :aria-selected="i === cursor"
                class="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2" :class="i === cursor ? 'bg-wash' : ''"
                @mousedown.prevent="go(h)" @mouseenter="cursor = i">
              <Avatar v-if="h.kind === 'person'" :name="h.label" size="sm" />
              <span v-else class="grid size-7 place-items-center rounded-md bg-subtle text-muted"><Icon :name="h.icon ?? 'arrowRight'" :size="15" /></span>
              <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ h.label }}</span>
              <span class="truncate text-xs text-muted">{{ h.meta }}</span>
            </li>
            <li v-if="!hits.length" class="px-3 py-6 text-center text-sm text-muted">{{ t('No results for “{q}”', 'Aucun résultat pour « {q} »', { q: q.trim() }) }}</li>
          </ul>
        </div>

        <LangToggle class="ml-auto" />
        <a href="/" target="_blank" class="btn-quiet hidden sm:inline-flex"><Icon name="external" :size="15" />{{ t('Voting page', 'Page de vote') }}</a>
      </header>

      <main class="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div class="mx-auto max-w-[1180px]">
          <RouterView />
        </div>
      </main>
    </div>

    <!-- toasts -->
    <div class="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2" aria-live="polite">
      <TransitionGroup name="toast">
        <p v-for="m in toasts" :key="m.id" class="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-medium text-white shadow-[0_12px_32px_-10px_rgb(13_27_42_/_0.5)]"
           :class="m.tone === 'ok' ? 'bg-ink' : 'bg-bad'">
          <Icon :name="m.tone === 'ok' ? 'check' : 'alert'" :size="17" :class="m.tone === 'ok' ? 'text-momo' : ''" />{{ m.text }}
        </p>
      </TransitionGroup>
    </div>
  </div>
</template>

<style scoped>
.toast-enter-active, .toast-leave-active { transition: all 0.35s var(--ease-out-expo); }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(10px); }
</style>
