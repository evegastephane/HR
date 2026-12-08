<script setup lang="ts">
import { computed } from 'vue'

// a photo, when the person has one (annual nominees), replaces the initials
const props = withDefaults(defineProps<{ name: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; photo?: string | null }>(), { size: 'md', photo: null })

// four cool tints from the MoMo blue, picked from the name so a person keeps their colour everywhere
const TINTS = [
  'bg-brand-soft text-brand-deep',
  'bg-[#e2eef0] text-[#0c5561]',
  'bg-[#e9eef1] text-[#33505e]',
  'bg-[#e0ebf3] text-[#1b4d72]',
]
const tint = computed(() => {
  let h = 0
  for (const c of props.name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return TINTS[h % TINTS.length]
})
const initials = computed(() => props.name.split(/[\s.@_-]+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?')
const SIZE = {
  xs: 'size-5 rounded-[4px] text-[10px]',
  sm: 'size-7 rounded-[5px] text-[11px]',
  md: 'size-8 rounded-md text-meta',
  lg: 'size-11 rounded-md text-sec',
  xl: 'size-14 rounded-lg text-sec',
}
</script>

<template>
  <img v-if="photo" :src="photo" alt="" class="shrink-0 bg-subtle object-cover" :class="SIZE[size]" />
  <span v-else class="inline-grid shrink-0 place-items-center font-bold" :class="[tint, SIZE[size]]" aria-hidden="true">{{ initials }}</span>
</template>
