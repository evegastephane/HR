<script setup lang="ts">
import { STATUS_LABEL, type SurveyStatus } from '../../lib/status'

defineProps<{ status: SurveyStatus }>()
const DOT = { open: 'bg-ok', scheduled: 'bg-navy', closed: 'bg-[#a3abb6]' } as const
</script>

<template>
  <span class="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-2 text-xs font-medium text-ink">
    <span class="size-1.5 rounded-full" :class="DOT[status]" />{{ STATUS_LABEL[status] }}
  </span>
</template>
