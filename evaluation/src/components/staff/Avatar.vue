<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ name: string; size?: 'sm' | 'md' | 'lg' }>(), { size: 'md' })

// four brand-derived tints, picked from the name so a person keeps their colour everywhere
const TINTS = [
  'bg-[#e8eef9] text-[#0a3a85]',
  'bg-[#fff3c4] text-[#5c4600]',
  'bg-[#e3f0f4] text-[#00466b]',
  'bg-[#eef0f3] text-[#3a4654]',
]
const tint = computed(() => {
  let h = 0
  for (const c of props.name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TINTS[h % TINTS.length]
})
const initials = computed(() => props.name.split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?')
const SIZE = { sm: 'size-7 text-[0.6875rem]', md: 'size-8 text-xs', lg: 'size-12 text-base' }
</script>

<template>
  <span class="inline-grid shrink-0 place-items-center rounded-full font-semibold" :class="[tint, SIZE[size]]" aria-hidden="true">{{ initials }}</span>
</template>
