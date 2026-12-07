<script setup lang="ts">
import Icon from '../Icon.vue'

// A stroke pictogram in a square tile, as on a wayfinding sign (MMC-Qr's SignTile).
//   blue: page marker · yellow: "you are here" / active · soft: discreet marker · rail: inactive on the blue bar
withDefaults(defineProps<{ icon: string; tone?: 'blue' | 'yellow' | 'soft' | 'rail' | 'plain'; size?: 'xs' | 'sm' | 'md' }>(), {
  tone: 'blue', size: 'sm',
})
const TONE = {
  blue: 'bg-brand text-white',
  yellow: 'bg-momo text-brand-deep',
  soft: 'bg-brand-soft text-brand',
  rail: 'bg-white/10 text-white',
  plain: 'text-current',
} as const
const SIZE = {
  xs: { box: 'size-6 rounded-[4px]', icon: 14 },
  sm: { box: 'size-7 rounded-[5px]', icon: 16 },
  md: { box: 'size-9 rounded-md', icon: 18 },
} as const
</script>

<template>
  <span aria-hidden="true" class="inline-grid shrink-0 place-items-center transition-colors duration-150" :class="[TONE[tone], SIZE[size].box]">
    <Icon :name="icon" :size="SIZE[size].icon" />
  </span>
</template>
