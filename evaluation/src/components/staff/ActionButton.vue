<script setup lang="ts">
import { computed } from 'vue'
import Icon from '../Icon.vue'

// The screen's one main action: a yellow panel, the arrow in a blue tile that moves a notch on hover.
// An arrow moves right, a download moves down, in the direction of its pictogram.
const props = withDefaults(defineProps<{ to?: string; icon?: string; type?: 'button' | 'submit'; disabled?: boolean }>(), {
  icon: 'arrowRight', type: 'button',
})
const nudge = computed(() => ({
  arrowRight: 'group-hover/action:translate-x-0.5 group-focus-visible/action:translate-x-0.5',
  download: 'group-hover/action:translate-y-0.5 group-focus-visible/action:translate-y-0.5',
}[props.icon] ?? ''))
</script>

<template>
  <RouterLink v-if="to" :to="to" class="btn-action group/action">
    <span><slot /></span>
    <span aria-hidden="true" class="grid size-7 place-items-center rounded-[5px] bg-brand text-white transition-transform duration-200 ease-out-expo motion-reduce:transform-none" :class="nudge">
      <Icon :name="icon" :size="15" />
    </span>
  </RouterLink>
  <button v-else :type="type" :disabled="disabled" class="btn-action group/action">
    <span><slot /></span>
    <span aria-hidden="true" class="grid size-7 place-items-center rounded-[5px] bg-brand text-white transition-transform duration-200 ease-out-expo motion-reduce:transform-none" :class="nudge">
      <Icon :name="icon" :size="15" />
    </span>
  </button>
</template>
