<script setup lang="ts">
import { lang } from '../lib/i18n'

// EN | FR switch. tone=dark on the night-blue voting stage, light in the HR console.
withDefaults(defineProps<{ tone?: 'light' | 'dark' }>(), { tone: 'light' })
const OPTIONS = [
  { value: 'en', label: 'EN', name: 'English' },
  { value: 'fr', label: 'FR', name: 'Français' },
] as const
</script>

<template>
  <div class="inline-flex rounded-lg p-0.5 text-xs font-semibold" role="group" aria-label="Language / Langue"
       :class="tone === 'dark' ? 'bg-white/10' : 'bg-paper ring-1 ring-line'">
    <button v-for="o in OPTIONS" :key="o.value" type="button" :lang="o.value" :title="o.name"
            :aria-pressed="lang === o.value" @click="lang = o.value"
            class="h-7 min-w-9 rounded-md px-2 transition"
            :class="lang === o.value
              ? (tone === 'dark' ? 'bg-momo text-ink' : 'bg-white text-ink shadow-[0_1px_2px_rgb(13_27_42_/_0.12)]')
              : (tone === 'dark' ? 'text-mist hover:text-white' : 'text-muted hover:text-ink')">
      {{ o.label }}
    </button>
  </div>
</template>
