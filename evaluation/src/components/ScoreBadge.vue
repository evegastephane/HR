<script setup lang="ts">
import { fmt } from '../lib/api'
import { t } from '../lib/i18n'
// Average score out of 5: number + a short bar. tone=dark for night-blue surfaces.
withDefaults(defineProps<{ value: number; tone?: 'light' | 'dark'; bar?: boolean }>(), { tone: 'light', bar: true })
</script>

<template>
  <span class="inline-flex items-center gap-2.5" :aria-label="t('{v} out of 5', '{v} sur 5', { v: fmt(value) })">
    <span v-if="bar" class="h-1.5 w-14 overflow-hidden rounded-full" :class="tone === 'dark' ? 'bg-white/15' : 'bg-line'" aria-hidden="true">
      <span class="block h-full rounded-full bg-navy" :style="{ width: (value / 5) * 100 + '%' }" />
    </span>
    <span class="num whitespace-nowrap font-bold">{{ fmt(value) }}<span class="text-[0.8em] font-semibold" :class="tone === 'dark' ? 'text-mist' : 'text-muted'">/5</span></span>
  </span>
</template>
