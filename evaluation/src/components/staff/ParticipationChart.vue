<script setup lang="ts">
import { computed, ref } from 'vue'
import { locale, pl, t } from '../../lib/i18n'

// Cumulative votes over the survey window, drawn as a step line (votes arrive one at a time).
const props = defineProps<{
  votes: string[]          // ISO timestamps of the survey's votes
  start: string            // survey opening
  end: string | null       // planned or manual closing
  total: number            // people who can vote
}>()

const W = 1000
const H = 200
const now = Date.now()

const times = computed(() => props.votes.map(v => new Date(v).getTime()).sort((a, b) => a - b))
const t0 = computed(() => new Date(props.start).getTime())
const t1 = computed(() => {
  const last = times.value.at(-1) ?? t0.value
  const end = props.end ? new Date(props.end).getTime() : Math.max(now, last)
  return Math.max(end, last, t0.value + 3600_000)
})
// the line stops at "now" while the survey runs, at the end once it is over
const tStop = computed(() => Math.min(Math.max(now, times.value.at(-1) ?? t0.value), t1.value))
const ymax = computed(() => Math.max(props.total, times.value.length, 1))

const x = (t: number) => ((t - t0.value) / (t1.value - t0.value)) * W
const y = (c: number) => H - (c / ymax.value) * H

const linePath = computed(() => {
  let d = `M0 ${H}`
  times.value.forEach((t, i) => { d += ` H${x(t).toFixed(1)} V${y(i + 1).toFixed(1)}` })
  return d + ` H${x(tStop.value).toFixed(1)}`
})
const areaPath = computed(() => `${linePath.value} V${H} H0 Z`)

const pct = (t: number) => `${Math.min(100, Math.max(0, (x(t) / W) * 100))}%`
const pctY = (c: number) => `${(y(c) / H) * 100}%`
const count = computed(() => times.value.length)
const showNow = computed(() => now > t0.value && now < t1.value)

const yTicks = computed(() => {
  const half = Math.round(props.total / 2)
  return [...new Set([0, half, props.total])].filter(v => v <= ymax.value)
})

const shortSpan = computed(() => t1.value - t0.value < 2 * 86400_000)
const fmt = (t: number, withTime = shortSpan.value) =>
  new Date(t).toLocaleString(locale(), withTime ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short' })
const xTicks = computed(() => [t0.value, (t0.value + t1.value) / 2, t1.value])

// hover read-out
const hoverT = ref<number | null>(null)
function onMove(e: PointerEvent) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
  const t = t0.value + ratio * (t1.value - t0.value)
  hoverT.value = Math.min(t, tStop.value)
}
const hoverCount = computed(() => (hoverT.value === null ? 0 : times.value.filter(t => t <= hoverT.value!).length))
const label = computed(() =>
  t('Turnout: {n} vote{s} out of {total} people, from {a} to {b}.', 'Participation : {n} vote{s} sur {total} personnes, du {a} au {b}.',
    { n: count.value, s: pl(count.value), total: props.total, a: fmt(t0.value, false), b: fmt(t1.value, false) }))
</script>

<template>
  <div class="relative pl-8" role="img" :aria-label="label">
    <!-- y axis -->
    <div class="pointer-events-none absolute left-0 top-0 h-56 w-7 xl:h-48" aria-hidden="true">
      <span v-for="v in yTicks" :key="v" class="num absolute right-1 -translate-y-1/2 text-[0.6875rem] text-muted" :style="{ top: pctY(v) }">{{ v }}</span>
    </div>

    <div class="relative h-56 xl:h-48" @pointermove="onMove" @pointerleave="hoverT = null">
      <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" class="absolute inset-0 size-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="pc-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stop-color="#0a3a85" stop-opacity="0.16" />
            <stop offset="1" stop-color="#0a3a85" stop-opacity="0" />
          </linearGradient>
        </defs>
        <line v-for="v in yTicks" :key="v" x1="0" :x2="W" :y1="y(v)" :y2="y(v)" :stroke="v === total ? '#a3abb6' : '#e3e6eb'" vector-effect="non-scaling-stroke"
              :stroke-dasharray="v === total ? '4 4' : undefined" />
        <path :d="areaPath" fill="url(#pc-fill)" />
        <path :d="linePath" fill="none" stroke="#0a3a85" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
      </svg>

      <!-- target label on the dashed 100 % line -->
      <span class="pointer-events-none absolute right-0 -translate-y-[calc(100%+4px)] text-[0.6875rem] font-medium text-muted" :style="{ top: pctY(total) }">
        {{ t('Target: {n}', 'Objectif : {n}', { n: total }) }}
      </span>

      <!-- now marker -->
      <div v-if="showNow" class="pointer-events-none absolute inset-y-0 border-l border-dashed border-[#c3c9d2]" :style="{ left: pct(now) }">
        <span class="absolute -top-5 -translate-x-1/2 whitespace-nowrap text-[0.6875rem] font-medium text-muted">{{ t('Now', 'Maintenant') }}</span>
      </div>

      <!-- current value -->
      <span v-if="count" class="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-navy ring-1 ring-navy"
            :style="{ left: pct(tStop), top: pctY(count) }" />

      <p v-if="!count" class="absolute inset-0 grid place-items-center text-sm text-muted">{{ t('No votes yet', 'Pas encore de vote') }}</p>

      <!-- hover read-out -->
      <template v-if="hoverT !== null && count">
        <div class="pointer-events-none absolute inset-y-0 border-l border-navy/40" :style="{ left: pct(hoverT) }" />
        <div class="pointer-events-none absolute top-1 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white shadow-[0_8px_24px_-8px_rgb(13_27_42_/_0.45)]"
             :style="{ left: `clamp(70px, ${pct(hoverT)}, calc(100% - 70px))` }">
          <span class="text-[#c7d0db]">{{ fmt(hoverT, true) }}</span>
          <span class="num ml-2 font-semibold">{{ hoverCount }} vote{{ pl(hoverCount) }} · {{ Math.round((hoverCount / Math.max(total, 1)) * 100) }}&nbsp;%</span>
        </div>
      </template>
    </div>

    <!-- x axis -->
    <div class="relative mt-2 h-4" aria-hidden="true">
      <span v-for="(t, i) in xTicks" :key="i" class="num absolute text-[0.6875rem] text-muted"
            :class="i === 0 ? 'left-0' : i === 2 ? 'right-0' : '-translate-x-1/2'" :style="i === 1 ? { left: '50%' } : undefined">{{ fmt(t) }}</span>
    </div>
  </div>
</template>
