<script setup lang="ts">
import Icon from './Icon.vue'

defineProps<{ message: string }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div role="alert" class="flex flex-wrap items-center gap-3 rounded-2xl border border-bad/25 bg-bad/5 px-5 py-4 text-sm">
    <Icon name="alert" :size="18" class="shrink-0 text-bad" />
    <p class="min-w-0 flex-1">
      <strong class="font-semibold">Chargement impossible.</strong>
      <span class="text-muted"> {{ message }}</span>
    </p>
    <button type="button" class="btn-quiet py-2" @click="$emit('retry')"><Icon name="rotate" :size="16" />Réessayer</button>
  </div>
</template>
