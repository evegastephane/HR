<script setup lang="ts">
import Icon from '../Icon.vue'
import SignTile from './SignTile.vue'

// Page sign: where I am (tile + title), what this page is for, and its actions on the right.
// A detail page shows a back arrow instead of the tile.
defineProps<{ title: string; icon?: string; description?: string; back?: { to: string; label: string } }>()
</script>

<template>
  <header class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
    <div class="flex min-w-0 items-center gap-3">
      <RouterLink v-if="back" :to="back.to" class="btn-icon -ml-1.5 shrink-0" :aria-label="back.label" :title="back.label">
        <Icon name="arrowLeft" :size="18" />
      </RouterLink>
      <SignTile v-else-if="icon" :icon="icon" size="md" />
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h1 class="h-page">{{ title }}</h1>
          <slot name="badge" />
        </div>
        <p v-if="description || $slots.description" class="mt-0.5 text-body text-muted">
          <slot name="description">{{ description }}</slot>
        </p>
      </div>
    </div>
    <div v-if="$slots.default" class="flex flex-wrap items-center gap-2">
      <slot />
    </div>
  </header>
</template>
