<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../lib/i18n'

const props = defineProps<{ modelValue: number | undefined; label?: string }>()
const emit = defineEmits<{ 'update:modelValue': [number] }>()

const WORDS = computed(() => ['', t('Poor', 'Insuffisant'), t('Fair', 'Passable'), t('Good', 'Bien'), t('Very good', 'Très bien'), t('Excellent', 'Excellent')])

function onKey(e: KeyboardEvent) {
  const v = props.modelValue || 0
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { emit('update:modelValue', Math.min(5, v + 1)); e.preventDefault() }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { emit('update:modelValue', Math.max(1, (v || 2) - 1)); e.preventDefault() }
  if (/^[1-5]$/.test(e.key)) emit('update:modelValue', Number(e.key))
}
</script>

<template>
  <div>
    <div role="radiogroup" :aria-label="label ?? 'Score'" tabindex="0" @keydown="onKey"
         class="grid grid-cols-5 gap-2 rounded-2xl sm:gap-3">
      <button v-for="n in 5" :key="n" type="button" role="radio" tabindex="-1"
              :aria-checked="modelValue === n" :aria-label="t('{n} out of 5: {w}', '{n} sur 5 : {w}', { n, w: WORDS[n] })"
              @click="emit('update:modelValue', n)"
              class="score-tile grid aspect-square place-items-center rounded-2xl border-2 text-3xl font-extrabold transition duration-300 ease-out-expo sm:text-4xl"
              :class="modelValue === n
                ? 'border-momo bg-momo text-ink scale-[1.06] shadow-[0_12px_28px_-8px_rgb(255_204_0_/_0.55)]'
                : modelValue && n < modelValue
                  ? 'border-momo/50 bg-momo/15 text-momo hover:bg-momo/25'
                  : 'border-white/25 bg-[#002c4a]/50 text-white hover:border-white/60 active:scale-95'">
        <span class="num">{{ n }}</span>
      </button>
    </div>
    <div class="mt-3 flex justify-between text-xs font-semibold text-mist" aria-hidden="true">
      <span>{{ WORDS[1] }}</span><span>{{ WORDS[5] }}</span>
    </div>
    <p class="mt-5 h-7 text-center text-xl font-bold" aria-live="polite">{{ WORDS[modelValue || 0] }}</p>
  </div>
</template>
