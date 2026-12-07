<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AnimatePresence, MotionConfig, motion } from 'motion-v'
import { api, displayName, roleLabel, session } from '../../lib/api'
import { resetDemo } from '../../lib/demo'
import { toasts } from '../../lib/toast'
import { lang, t } from '../../lib/i18n'
import { adminNav, lastConsolePage, mainNav, settingsSections, type NavItem } from '../../lib/nav'
import Icon from '../../components/Icon.vue'
import Avatar from '../../components/staff/Avatar.vue'
import CommandPalette from '../../components/staff/CommandPalette.vue'
import NavRow from '../../components/staff/NavRow.vue'
import Segmented from '../../components/staff/Segmented.vue'

const route = useRoute()
const router = useRouter()
const EASE = [0.16, 1, 0.3, 1] as const
const FOLD = { duration: 0.3, ease: EASE }
const NAV_W = 240
const RAIL_W = 60
const PANEL_W = 264

// ---------- frame: blue bar + light sheet ----------
const mq = window.matchMedia('(min-width: 1024px)')
const wide = ref(mq.matches)
const onMq = (e: MediaQueryListEvent) => (wide.value = e.matches)

const collapsed = ref(localStorage.getItem('hr-nav-collapsed') === '1')
watch(collapsed, v => localStorage.setItem('hr-nav-collapsed', v ? '1' : '0'))
const inSettings = computed(() => route.path.startsWith('/admin/parametres'))
// the bar folds into a rail by choice, and always while the settings panel is open
const rail = computed(() => wide.value && (collapsed.value || inSettings.value))
const drawer = ref(false)
const palette = ref(false)
const menuOpen = ref(false)
const sheet = ref<HTMLElement | null>(null)

watch(() => route.path, (path, old) => {
  drawer.value = false
  menuOpen.value = false
  if (!path.startsWith('/admin/parametres')) lastConsolePage.value = route.fullPath
  if (old !== undefined && old !== path) sheet.value?.scrollTo({ top: 0 })
}, { immediate: true })

// ---------- navigation ----------
const items = computed(() => mainNav())
const admin = computed(() => (session.role === 'it' ? adminNav() : []))
const isActive = (i: NavItem) => (i.exact ? route.path === i.to : route.path.startsWith(i.to))

const sections = computed(() => settingsSections(session.role))
const settingsQuery = ref('')
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const shownSections = computed(() => {
  const n = norm(settingsQuery.value.trim())
  return sections.value.filter(s => !n || norm(`${s.label} ${s.keywords}`).includes(n))
})
const activeSection = computed(() => String(route.params.section ?? 'profil'))
function openFirstSection() {
  const s = shownSections.value[0]
  if (s) router.push(`/admin/parametres/${s.id}`)
}
function leaveSettings() {
  settingsQuery.value = ''
  router.push(lastConsolePage.value || '/admin')
}
const host = location.host

// ---------- rail tooltips ----------
const tip = ref<{ label: string; y: number } | null>(null)
function showTip(e: Event | null, label: string) {
  if (!e || !rail.value) { tip.value = null; return }
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  tip.value = { label, y: r.top + r.height / 2 }
}
watch(rail, () => (tip.value = null))

// ---------- account menu ----------
const anchor = ref<{ left: number; bottom: number } | null>(null)
function toggleMenu(e: MouseEvent) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  anchor.value = { left: r.left, bottom: window.innerHeight - r.top + 6 }
  menuOpen.value = !menuOpen.value
  tip.value = null
}
const langModel = computed({ get: () => lang.value, set: v => (lang.value = v) })

async function logout() {
  menuOpen.value = false
  await api.signOut()
  session.role = null
  router.replace('/admin/connexion')
}
function restartDemo() {
  resetDemo()
  location.reload()
}

// ---------- keyboard ----------
function onKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null
  const typing = !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)
  if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); palette.value = true; return }
  if (e.key === 'Escape') { menuOpen.value = false; drawer.value = false }
  // AZERTY types "[" with AltGr, which reports Ctrl + Alt
  const altGr = e.getModifierState?.('AltGraph')
  if (typing || ((e.ctrlKey || e.metaKey || e.altKey) && !altGr) || palette.value) return
  if (e.key === '/') { e.preventDefault(); palette.value = true }
  if (e.key === '[' && wide.value && !inSettings.value) { e.preventDefault(); collapsed.value = !collapsed.value }
}

// the browser chrome follows the frame on phones
const themeMeta = document.querySelector('meta[name="theme-color"]')
const prevTheme = themeMeta?.getAttribute('content') ?? ''
onMounted(() => {
  mq.addEventListener('change', onMq)
  window.addEventListener('keydown', onKey)
  themeMeta?.setAttribute('content', '#004f71')
})
onBeforeUnmount(() => {
  mq.removeEventListener('change', onMq)
  window.removeEventListener('keydown', onKey)
  themeMeta?.setAttribute('content', prevTheme)
})
</script>

<template>
  <MotionConfig reduced-motion="user">
    <div class="staff flex h-dvh overflow-hidden bg-brand">
      <!-- ================= the blue bar ================= -->
      <motion.aside id="console-nav" :aria-label="t('Main navigation', 'Navigation principale')"
                    class="on-blue fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col overflow-hidden bg-brand text-white lg:relative lg:z-auto"
                    :class="!wide && drawer ? 'shadow-[12px_0_40px_-12px_rgb(0_29_43_/_0.6)]' : ''"
                    :inert="!wide && !drawer ? true : undefined"
                    :initial="false"
                    :animate="wide ? { width: rail ? RAIL_W : NAV_W, x: 0 } : { width: 272, x: drawer ? 0 : -290 }"
                    :transition="FOLD">
        <!-- brand -->
        <div class="flex h-14 shrink-0 items-center gap-2.5 pl-3.5 pr-2.5">
          <button v-if="rail && !inSettings" type="button" class="group/logo relative grid size-8 shrink-0 place-items-center rounded-md bg-white p-[3px]"
                  :aria-label="t('Expand the menu', 'Développer le menu')"
                  @click="collapsed = false" @mouseenter="showTip($event, t('Expand the menu  [', 'Développer le menu  ['))" @mouseleave="tip = null"
                  @focus="showTip($event, t('Expand the menu  [', 'Développer le menu  ['))" @blur="tip = null">
            <img src="/img/momo-icon.png" alt="" width="26" height="26" class="size-full rounded-[4px] transition-opacity duration-150 group-hover/logo:opacity-0 group-focus-visible/logo:opacity-0" />
            <Icon name="sidebar" :size="17" class="absolute text-brand opacity-0 transition-opacity duration-150 group-hover/logo:opacity-100 group-focus-visible/logo:opacity-100" />
          </button>
          <RouterLink v-else to="/admin" class="grid size-8 shrink-0 place-items-center rounded-md bg-white p-[3px]" :aria-label="t('MoMo-HR, home', 'MoMo-HR, accueil')">
            <img src="/img/momo-icon.png" alt="" width="26" height="26" class="size-full rounded-[4px]" />
          </RouterLink>
          <motion.div class="min-w-0 flex-1 whitespace-nowrap leading-tight" :initial="false" :animate="{ opacity: rail ? 0 : 1 }"
                      :transition="{ duration: rail ? 0.12 : 0.22, delay: rail ? 0 : 0.08 }">
            <span class="block text-sec font-extrabold tracking-[0.01em]">MoMo-HR</span>
            <span class="block text-meta font-semibold text-momo">Fintech HR Day</span>
          </motion.div>
          <button v-if="wide && !rail" type="button" class="btn-rail" :aria-label="t('Collapse the menu', 'Réduire le menu')"
                  :title="t('Collapse the menu  [', 'Réduire le menu  [')" @click="collapsed = true">
            <Icon name="sidebar" :size="17" />
          </button>
          <button v-if="!wide" type="button" class="btn-rail" :aria-label="t('Close the menu', 'Fermer le menu')" @click="drawer = false">
            <Icon name="x" :size="18" />
          </button>
        </div>

        <!-- quick search -->
        <div class="shrink-0 px-2.5 pb-2">
          <button type="button" class="flex h-9 w-full items-center gap-2.5 rounded-md bg-white/[0.08] pl-1.5 pr-2.5 text-white/80 ring-1 ring-inset ring-white/12 transition-colors duration-150 hover:bg-white/[0.12] hover:text-white"
                  :aria-label="t('Search (Ctrl K)', 'Rechercher (Ctrl K)')" aria-haspopup="dialog"
                  @click="palette = true" @mouseenter="showTip($event, t('Search  Ctrl K', 'Rechercher  Ctrl K'))" @mouseleave="tip = null"
                  @focus="showTip($event, t('Search  Ctrl K', 'Rechercher  Ctrl K'))" @blur="tip = null">
            <span class="grid size-7 shrink-0 place-items-center"><Icon name="search" :size="16" /></span>
            <motion.span class="flex min-w-0 flex-1 items-center justify-between gap-2 whitespace-nowrap text-body" :initial="false"
                         :animate="{ opacity: rail ? 0 : 1 }" :transition="{ duration: rail ? 0.12 : 0.22, delay: rail ? 0 : 0.08 }">
              <span>{{ t('Search', 'Rechercher') }}</span><span class="hidden text-meta text-white/70 lg:inline">Ctrl K</span>
            </motion.span>
          </button>
        </div>

        <!-- pages -->
        <nav class="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2.5 pb-3" :aria-label="t('Pages', 'Pages')">
          <ul class="space-y-0.5">
            <li v-for="i in items" :key="i.to">
              <NavRow :to="i.to" :label="i.label" :icon="i.icon" :active="isActive(i)" :rail="rail" group="nav-active" @tip="e => showTip(e, i.label)" />
            </li>
          </ul>
          <template v-if="admin.length">
            <div class="relative mb-1 mt-4 h-5" aria-hidden="true">
              <motion.p class="absolute inset-x-1.5 top-0 whitespace-nowrap text-meta font-semibold text-white/70" :initial="false" :animate="{ opacity: rail ? 0 : 1 }">
                {{ t('Administration', 'Administration') }}
              </motion.p>
              <motion.span class="absolute inset-x-2 top-1/2 h-px bg-white/15" :initial="false" :animate="{ opacity: rail ? 1 : 0 }" />
            </div>
            <ul class="space-y-0.5" :aria-label="t('Administration', 'Administration')">
              <li v-for="i in admin" :key="i.to">
                <NavRow :to="i.to" :label="i.label" :icon="i.icon" :active="isActive(i)" :rail="rail" group="nav-active" @tip="e => showTip(e, i.label)" />
              </li>
            </ul>
          </template>
        </nav>

        <!-- bottom: voting page, settings, account -->
        <div class="shrink-0 space-y-0.5 border-t border-white/12 px-2.5 py-2">
          <NavRow href="/" icon="eye" :label="t('Voting page', 'Page de vote')" :rail="rail" @tip="e => showTip(e, t('Voting page', 'Page de vote'))" />
          <NavRow to="/admin/parametres" icon="settings" :label="t('Settings', 'Paramètres')" :active="inSettings" :rail="rail" group="nav-active"
                  @tip="e => showTip(e, t('Settings', 'Paramètres'))" />
          <button type="button" class="flex h-11 w-full items-center gap-2.5 rounded-md px-1.5 text-left transition-colors duration-150 hover:bg-white/[0.08]"
                  aria-haspopup="menu" :aria-expanded="menuOpen" :aria-label="t('Account: {n}', 'Compte : {n}', { n: displayName() })"
                  @click="toggleMenu" @mouseenter="showTip($event, displayName())" @mouseleave="tip = null">
            <span class="grid size-7 shrink-0 place-items-center"><Avatar :name="displayName() || '?'" size="sm" /></span>
            <motion.span class="min-w-0 flex-1 whitespace-nowrap leading-tight" :initial="false" :animate="{ opacity: rail ? 0 : 1 }"
                         :transition="{ duration: rail ? 0.12 : 0.22, delay: rail ? 0 : 0.08 }">
              <span class="block truncate text-body font-semibold text-white">{{ displayName() }}</span>
              <span class="block truncate text-meta text-white/70">{{ roleLabel(session.role) }}</span>
            </motion.span>
            <Icon v-if="!rail" name="chevronUpDown" :size="15" class="shrink-0 text-white/70" />
          </button>
        </div>
      </motion.aside>

      <!-- ================= settings panel (« < Settings ») ================= -->
      <AnimatePresence :initial="false">
        <motion.aside v-if="wide && inSettings" key="settings-panel" :aria-label="t('Settings', 'Paramètres')"
                      class="on-blue relative flex shrink-0 overflow-hidden border-l border-white/12 bg-brand text-white"
                      :initial="{ width: 0 }" :animate="{ width: PANEL_W }" :exit="{ width: 0 }" :transition="FOLD">
          <motion.div class="flex h-full shrink-0 flex-col" :style="{ width: PANEL_W + 'px' }"
                      :initial="{ x: -20, opacity: 0 }" :animate="{ x: 0, opacity: 1 }" :transition="{ duration: 0.32, ease: EASE, delay: 0.04 }">
            <div class="flex h-14 shrink-0 items-center gap-1 px-2.5">
              <button type="button" class="btn-rail" :aria-label="t('Close the settings', 'Fermer les paramètres')" :title="t('Back', 'Retour')" @click="leaveSettings">
                <Icon name="chevronLeft" :size="18" />
              </button>
              <h2 class="text-sec font-bold">{{ t('Settings', 'Paramètres') }}</h2>
            </div>

            <form class="shrink-0 px-2.5" role="search" @submit.prevent="openFirstSection">
              <label class="relative block">
                <span class="sr-only">{{ t('Search the settings', 'Rechercher dans les paramètres') }}</span>
                <Icon name="search" :size="15" class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/70" />
                <input v-model="settingsQuery" type="search" autocomplete="off"
                       :placeholder="t('Search the settings', 'Rechercher dans les paramètres')"
                       class="h-9 w-full rounded-md bg-white/[0.08] pl-8 pr-2.5 text-body text-white ring-1 ring-inset ring-white/12 transition-colors duration-150 placeholder:text-white/70 hover:bg-white/[0.12] focus:bg-white/[0.12] focus:outline-none focus:ring-momo" />
              </label>
            </form>

            <div class="mx-2.5 mt-3 flex shrink-0 items-center gap-2.5 rounded-md bg-white/[0.08] px-2.5 py-2 ring-1 ring-inset ring-white/12">
              <span class="min-w-0 flex-1 leading-tight">
                <span class="block truncate text-body font-semibold">MoMo-HR · Fintech HR Day</span>
                <span class="block truncate text-meta text-white/70">{{ host }}</span>
              </span>
              <span class="grid size-8 shrink-0 place-items-center rounded-md bg-white p-[3px]"><img src="/img/momo-icon.png" alt="" class="size-full rounded-[4px]" /></span>
            </div>

            <nav class="min-h-0 flex-1 overflow-y-auto px-2.5 py-3" :aria-label="t('Settings sections', 'Sections des paramètres')">
              <ul class="space-y-0.5">
                <li v-for="s in shownSections" :key="s.id">
                  <NavRow :to="`/admin/parametres/${s.id}`" :label="s.label" :icon="s.icon" :active="activeSection === s.id" :rail="false" group="settings-active" />
                </li>
              </ul>
              <p v-if="!shownSections.length" class="px-2 py-4 text-body text-white/70">{{ t('No setting matches.', 'Aucun paramètre ne correspond.') }}</p>
            </nav>

            <div class="flex shrink-0 items-center gap-2.5 border-t border-white/12 px-4 py-3">
              <Avatar :name="displayName() || '?'" size="sm" />
              <span class="min-w-0 flex-1 leading-tight">
                <span class="block truncate text-body font-semibold">{{ displayName() }}</span>
                <span class="block truncate text-meta text-white/70">{{ roleLabel(session.role) }}</span>
              </span>
            </div>
          </motion.div>
        </motion.aside>
      </AnimatePresence>

      <!-- ================= the sheet ================= -->
      <div class="flex min-w-0 flex-1 flex-col lg:pr-2 lg:pt-2">
        <header class="on-blue flex h-13 shrink-0 items-center gap-1.5 px-2 text-white lg:hidden">
          <button type="button" class="btn-rail" :aria-expanded="drawer" aria-controls="console-nav" :aria-label="t('Open the menu', 'Ouvrir le menu')" @click="drawer = true">
            <Icon name="menu" :size="20" />
          </button>
          <RouterLink to="/admin" class="flex items-center gap-2 rounded-md px-1 py-1">
            <span class="grid size-7 place-items-center rounded-[5px] bg-white p-[2px]"><img src="/img/momo-icon.png" alt="" class="size-full rounded-[3px]" /></span>
            <span class="text-sec font-extrabold">MoMo-HR</span>
          </RouterLink>
          <button type="button" class="btn-rail ml-auto" :aria-label="t('Search', 'Rechercher')" @click="palette = true"><Icon name="search" :size="18" /></button>
        </header>

        <main ref="sheet" class="relative min-h-0 flex-1 overflow-y-auto bg-ground text-ink lg:rounded-t-xl" :class="!wide ? 'rounded-t-xl' : ''">
          <div v-if="api.demo" class="flex items-center justify-center gap-2 border-b border-momo-deep/40 bg-momo-soft px-4 py-1.5 text-center text-meta">
            <Icon name="info" :size="14" class="shrink-0 text-brand" />
            <span><strong class="font-semibold">{{ t('Demo mode', 'Mode démo') }}</strong><span class="hidden sm:inline"> · {{ t('sample data stored in this browser', 'données d’exemple stockées dans ce navigateur') }}</span></span>
            <button type="button" class="font-semibold text-brand underline underline-offset-2 hover:no-underline" @click="restartDemo">{{ t('Reset', 'Réinitialiser') }}</button>
          </div>

          <div class="mx-auto w-full px-4 pb-12 pt-5 sm:px-6 lg:px-8 lg:pt-6" :class="inSettings ? 'max-w-[780px]' : 'max-w-[1120px]'">
            <RouterView v-slot="{ Component, route: r }">
              <motion.div :key="r.path.split('/')[2] ?? ''" :initial="{ opacity: 0.4, y: 4 }" :animate="{ opacity: 1, y: 0 }" :transition="{ duration: 0.2, ease: EASE }">
                <component :is="Component" :key="r.path" />
              </motion.div>
            </RouterView>
          </div>
        </main>
      </div>

      <!-- mobile drawer scrim -->
      <AnimatePresence>
        <motion.div v-if="!wide && drawer" key="scrim" class="fixed inset-0 z-30 bg-brand-deep/50" aria-hidden="true"
                    :initial="{ opacity: 0 }" :animate="{ opacity: 1 }" :exit="{ opacity: 0 }" :transition="{ duration: 0.2 }" @click="drawer = false" />
      </AnimatePresence>

      <!-- toasts -->
      <div class="pointer-events-none fixed bottom-4 right-4 z-[70] flex flex-col items-end gap-2" aria-live="polite">
        <AnimatePresence>
          <motion.p v-for="m in toasts" :key="m.id" layout
                    class="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-body font-semibold text-white shadow-[0_14px_34px_-12px_rgb(0_29_43_/_0.55)]"
                    :class="m.tone === 'ok' ? 'bg-ink' : 'bg-bad'"
                    :initial="{ opacity: 0, y: 12, scale: 0.98 }" :animate="{ opacity: 1, y: 0, scale: 1 }" :exit="{ opacity: 0, x: 24 }"
                    :transition="{ duration: 0.24, ease: EASE }">
            <Icon :name="m.tone === 'ok' ? 'check' : 'alert'" :size="16" :class="m.tone === 'ok' ? 'text-momo' : ''" />{{ m.text }}
          </motion.p>
        </AnimatePresence>
      </div>

      <CommandPalette v-model:open="palette" />

      <Teleport to="body">
        <!-- rail tooltip: glides from row to row -->
        <AnimatePresence>
          <motion.div v-if="tip && rail" key="rail-tip" role="tooltip"
                      class="staff pointer-events-none fixed left-[66px] z-[70] -translate-y-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-meta font-semibold text-white shadow-[0_8px_20px_-8px_rgb(0_29_43_/_0.5)]"
                      :initial="{ opacity: 0, x: -4, top: tip.y }" :animate="{ opacity: 1, x: 0, top: tip.y }" :exit="{ opacity: 0 }"
                      :transition="{ duration: 0.14, top: { duration: 0.2, ease: EASE } }">
            {{ tip.label }}
          </motion.div>
        </AnimatePresence>

        <!-- account menu -->
        <div v-if="menuOpen" class="fixed inset-0 z-[64]" aria-hidden="true" @click="menuOpen = false" />
        <AnimatePresence>
          <motion.div v-if="menuOpen && anchor" key="account-menu" role="menu" :aria-label="t('Account', 'Compte')"
                      class="staff fixed z-[65] w-64 rounded-lg bg-white p-1 text-ink shadow-[0_1px_3px_rgb(0_29_43_/_0.14),0_18px_40px_-14px_rgb(0_29_43_/_0.42)]"
                      :style="{ left: anchor.left + 'px', bottom: anchor.bottom + 'px' }"
                      :initial="{ opacity: 0, y: 6 }" :animate="{ opacity: 1, y: 0 }" :exit="{ opacity: 0, y: 4 }" :transition="{ duration: 0.16, ease: EASE }">
            <div class="flex items-center gap-2.5 px-2.5 py-2">
              <Avatar :name="displayName() || '?'" size="md" />
              <span class="min-w-0 leading-tight">
                <span class="block truncate font-semibold">{{ displayName() }}</span>
                <span class="block truncate text-meta text-muted">{{ session.email }} · {{ roleLabel(session.role) }}</span>
              </span>
            </div>
            <div class="my-1 h-px bg-line" />
            <RouterLink role="menuitem" to="/admin/parametres/profil" class="flex h-9 items-center gap-2.5 rounded-md px-2.5 font-semibold hover:bg-brand-soft" @click="menuOpen = false">
              <Icon name="user" :size="16" class="text-muted" />{{ t('Profile', 'Profil') }}
            </RouterLink>
            <div class="flex h-10 items-center justify-between gap-2 px-2.5">
              <span class="inline-flex items-center gap-2.5 font-semibold"><Icon name="globe" :size="16" class="text-muted" />{{ t('Language', 'Langue') }}</span>
              <Segmented id="menu-lang" v-model="langModel" :label="t('Language', 'Langue')" :options="[{ value: 'en', label: 'EN' }, { value: 'fr', label: 'FR' }]" />
            </div>
            <a role="menuitem" href="/" target="_blank" rel="noopener" class="flex h-9 items-center gap-2.5 rounded-md px-2.5 font-semibold hover:bg-brand-soft" @click="menuOpen = false">
              <Icon name="eye" :size="16" class="text-muted" />{{ t('Voting page', 'Page de vote') }}<Icon name="external" :size="13" class="ml-auto text-muted" />
            </a>
            <div class="my-1 h-px bg-line" />
            <button role="menuitem" type="button" class="flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 font-semibold text-bad hover:bg-bad-soft" @click="logout">
              <Icon name="logout" :size="16" />{{ t('Sign out', 'Se déconnecter') }}
            </button>
          </motion.div>
        </AnimatePresence>
      </Teleport>
    </div>
  </MotionConfig>
</template>
