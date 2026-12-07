<script setup lang="ts" generic="T extends string">
import { motion } from 'motion-v'

// Segmented tabs: the white pill slides from one option to the next.
defineProps<{ id: string; label: string; options: { value: T; label: string; count?: number }[] }>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div role="tablist" :aria-label="label" class="inline-flex shrink-0 rounded-md bg-ground p-0.5 ring-1 ring-line">
    <button v-for="o in options" :key="o.value" type="button" role="tab" :aria-selected="model === o.value"
            class="relative h-7 rounded-[5px] px-3 text-body font-semibold transition-colors duration-150"
            :class="model === o.value ? 'text-brand-deep' : 'text-muted hover:text-ink'"
            @click="model = o.value">
      <motion.span v-if="model === o.value" :layout-id="`seg-${id}`" aria-hidden="true"
                   class="absolute inset-0 rounded-[5px] bg-white shadow-[0_1px_2px_rgb(11_37_51_/_0.16)]"
                   :transition="{ type: 'spring', stiffness: 520, damping: 42 }" />
      <span class="relative">{{ o.label }}<span v-if="o.count !== undefined" class="num ml-1.5 font-medium text-muted">{{ o.count }}</span></span>
    </button>
  </div>
</template>
