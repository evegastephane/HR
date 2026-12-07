<script setup lang="ts">
import Icon from './Icon.vue'
import { t } from '../lib/i18n'

defineProps<{ message: string }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div role="alert" class="flex flex-wrap items-center gap-3 rounded-lg border border-bad/25 bg-bad-soft px-4 py-3 text-body">
    <Icon name="alert" :size="17" class="shrink-0 text-bad" />
    <p class="min-w-0 flex-1">
      <strong class="font-semibold text-bad">{{ t('Could not load.', 'Chargement impossible.') }}</strong>
      <span class="text-ink"> {{ message }}</span>
    </p>
    <button type="button" class="btn-quiet h-8" @click="$emit('retry')"><Icon name="rotate" :size="15" />{{ t('Retry', 'Réessayer') }}</button>
  </div>
</template>
