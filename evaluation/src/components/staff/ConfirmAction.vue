<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { AnimatePresence, motion } from 'motion-v'
import { t } from '../../lib/i18n'

// A sensitive action asks once, right under the button that started it, instead of the browser's
// confirm() box. The trigger is the default slot: call `ask` from it.
// Cancel takes the focus first, so Enter never ends a vote or deletes by accident.
withDefaults(defineProps<{
  title: string
  text?: string
  confirmLabel: string
  tone?: 'danger' | 'brand'
}>(), { tone: 'danger' })
const emit = defineEmits<{ confirm: [] }>()

const open = ref(false)
const pos = ref({ top: 0, right: 0 })
const box = ref<HTMLElement | null>(null)
const cancelBtn = ref<HTMLButtonElement | null>(null)
let opener: HTMLElement | null = null

function ask(e: Event) {
  opener = e.currentTarget as HTMLElement
  const r = opener.getBoundingClientRect()
  const right = Math.max(8, window.innerWidth - r.right)
  pos.value = { top: r.bottom + 8, right: Math.min(right, window.innerWidth - 296) }
  open.value = true
}
function close(refocus = true) {
  open.value = false
  if (refocus) opener?.focus()
}
function go() {
  close(false)
  emit('confirm')
}

const onDown = (e: PointerEvent) => { if (box.value && !box.value.contains(e.target as Node) && !opener?.contains(e.target as Node)) close(false) }
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
const onMove = () => close(false)
function listen(on: boolean) {
  if (on) {
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
  } else {
    document.removeEventListener('pointerdown', onDown, true)
    document.removeEventListener('keydown', onKey, true)
    document.removeEventListener('scroll', onMove, true)
    window.removeEventListener('resize', onMove)
  }
}
watch(open, async v => {
  listen(v)
  if (v) { await nextTick(); cancelBtn.value?.focus() }
})
onBeforeUnmount(() => listen(false))
defineExpose({ ask })
</script>

<template>
  <slot :ask="ask" :open="open" />
  <Teleport to="body">
    <AnimatePresence>
      <motion.div v-if="open" key="confirm" role="alertdialog" aria-modal="false" :aria-label="title"
                  class="staff fixed z-[66] w-72 rounded-lg bg-white text-ink shadow-[0_1px_3px_rgb(0_29_43_/_0.14),0_18px_40px_-14px_rgb(0_29_43_/_0.42)]"
                  :style="{ top: pos.top + 'px', right: pos.right + 'px' }"
                  :initial="{ opacity: 0, y: -4 }" :animate="{ opacity: 1, y: 0 }" :exit="{ opacity: 0, y: -4 }"
                  :transition="{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }">
        <div ref="box" class="p-3.5">
          <p class="h-sec">{{ title }}</p>
          <p v-if="text" class="mt-1 text-body text-muted">{{ text }}</p>
          <div class="mt-3 flex justify-end gap-2">
            <button ref="cancelBtn" type="button" class="btn-ghost h-8" @click="close()">{{ t('Cancel', 'Annuler') }}</button>
            <button type="button" class="h-8" :class="tone === 'danger' ? 'btn-bad' : 'btn-primary'" @click="go">{{ confirmLabel }}</button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  </Teleport>
</template>
