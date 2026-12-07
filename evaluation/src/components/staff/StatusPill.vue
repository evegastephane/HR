<script setup lang="ts">
import { statusLabel, type SurveyStatus } from '../../lib/status'

defineProps<{ status: SurveyStatus }>()
const TONE = {
  open: ['bg-ok-soft text-ok', 'bg-ok'],
  scheduled: ['bg-brand-soft text-brand', 'bg-brand'],
  closed: ['bg-subtle text-muted ring-1 ring-line', 'bg-[#93a7b2]'],
} as const
</script>

<template>
  <span class="pill" :class="TONE[status][0]">
    <span class="size-1.5 rounded-full" :class="TONE[status][1]" />{{ statusLabel(status) }}
  </span>
</template>
