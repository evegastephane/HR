<script setup lang="ts">
import { motion } from 'motion-v'
import Icon from '../Icon.vue'

// One row of the blue bar. The icon never moves: on the rail only the label is clipped and faded,
// so collapsing reads as the bar folding, not as a new layout. The active row carries the yellow tile,
// and its deep-blue plate slides from row to row (shared layoutId).
defineProps<{
  label: string
  icon: string
  rail: boolean
  to?: string
  href?: string
  active?: boolean
  /** layoutId shared by the rows of one list */
  group?: string
}>()
const emit = defineEmits<{ tip: [e: Event | null] }>()
</script>

<template>
  <component :is="to ? 'RouterLink' : href ? 'a' : 'button'" :to="to" :href="href"
             :type="!to && !href ? 'button' : undefined" :target="href ? '_blank' : undefined" :rel="href ? 'noopener' : undefined"
             class="group/row relative flex h-9 w-full items-center gap-2.5 rounded-md px-1.5 text-left text-body font-semibold transition-colors duration-150"
             :class="active ? 'text-white' : 'text-white/80 hover:bg-white/[0.08] hover:text-white'"
             :aria-current="active ? 'page' : undefined" :aria-label="rail ? label : undefined"
             @mouseenter="emit('tip', $event)" @mouseleave="emit('tip', null)" @focus="emit('tip', $event)" @blur="emit('tip', null)">
    <motion.span v-if="active && group" :layout-id="group" aria-hidden="true" class="absolute inset-0 rounded-md bg-brand-deep"
                 :transition="{ type: 'spring', stiffness: 480, damping: 42 }" />
    <span class="relative grid size-7 shrink-0 place-items-center rounded-[5px] transition-colors duration-150"
          :class="active ? 'bg-momo text-brand-deep' : ''">
      <Icon :name="icon" :size="17" />
    </span>
    <motion.span class="relative min-w-0 flex-1 truncate whitespace-nowrap" :initial="false" :animate="{ opacity: rail ? 0 : 1 }"
                 :transition="{ duration: rail ? 0.12 : 0.22, delay: rail ? 0 : 0.08 }">{{ label }}</motion.span>
    <Icon v-if="href && !rail" name="external" :size="14" class="relative shrink-0 text-white/70 opacity-0 transition-opacity duration-150 group-hover/row:opacity-100" />
  </component>
</template>
