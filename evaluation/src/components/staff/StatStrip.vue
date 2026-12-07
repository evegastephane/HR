<script setup lang="ts">
// One board cut by hairline rules, figures in Overpass Mono (MMC-Qr's StatBoard, at the console's scale).
// Cells stretch to fill each row, so any number of figures leaves no hole.
export interface Stat {
  label: string
  value: string | number
  unit?: string
  /** only when it adds a fact the label does not say */
  hint?: string
  tone?: 'default' | 'ok' | 'bad'
}
defineProps<{ items: Stat[]; loading?: boolean }>()
const TONE = { default: 'text-ink', ok: 'text-ok', bad: 'text-bad' }
</script>

<template>
  <dl class="flex flex-wrap gap-px overflow-hidden rounded-lg border border-line bg-line">
    <div v-for="it in items" :key="it.label" class="flex min-w-0 grow basis-36 flex-col gap-1 bg-white px-4 py-3">
      <dt class="truncate text-meta font-semibold text-muted">{{ it.label }}</dt>
      <dd class="min-w-0">
        <span v-if="loading" class="skel my-0.5 block h-5 w-14" />
        <span v-else class="fig block text-title font-semibold leading-tight" :class="TONE[it.tone ?? 'default']">
          {{ it.value }}<span v-if="it.unit" class="text-meta font-medium text-muted">&nbsp;{{ it.unit }}</span>
        </span>
        <span v-if="it.hint && !loading" class="mt-0.5 block truncate text-meta text-muted">{{ it.hint }}</span>
      </dd>
    </div>
  </dl>
</template>
