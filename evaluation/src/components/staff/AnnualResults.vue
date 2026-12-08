<script setup lang="ts">
import { computed } from 'vue'
import { rankAt, votesLabel, type CategoryResult } from '../../lib/annual'
import { pl, t } from '../../lib/i18n'
import { photoOf, usePhotos } from '../../lib/photo'
import Avatar from './Avatar.vue'
import SignTile from './SignTile.vue'

// The results of an annual survey: one panel per award category, nominees ranked by votes.
// Ties share a place; a nominee nobody chose has no place yet.
const props = withDefaults(defineProps<{ results: CategoryResult[]; limit?: number }>(), { limit: 0 })

const panels = computed(() => props.results.map(r => {
  const max = Math.max(r.rows[0]?.votes ?? 0, 1)
  const rows = r.rows.map((x, i) => ({ ...x, rank: x.votes ? rankAt(r.rows, i) : null, share: x.votes / max }))
  return { ...r, rows: props.limit ? rows.slice(0, props.limit) : rows, more: props.limit ? Math.max(rows.length - props.limit, 0) : 0 }
}))
usePhotos(() => panels.value.flatMap(p => (p.pick === 'person' ? p.rows.map(r => r.value) : [])))
</script>

<template>
  <div class="grid items-start gap-4 xl:grid-cols-2">
    <section v-for="p in panels" :key="p.category.id" class="panel overflow-hidden">
      <div class="panel-head">
        <div class="flex min-w-0 items-center gap-2.5">
          <SignTile :icon="p.pick === 'department' ? 'building' : 'user'" tone="soft" />
          <div class="min-w-0 leading-tight">
            <h2 class="h-sec truncate">{{ p.category.label }}</h2>
            <p class="text-meta text-muted">{{ p.pick === 'department' ? t('Department award', 'Prix de département') : t('Individual award', 'Prix individuel') }}</p>
          </div>
        </div>
        <span class="fig shrink-0 text-meta text-muted">{{ votesLabel(p.votes) }}</span>
      </div>

      <ol v-if="p.rows.length" class="divide-y divide-line">
        <li v-for="r in p.rows" :key="r.value" class="flex items-center gap-3 px-4 py-2">
          <span class="fig grid size-6 shrink-0 place-items-center rounded-[4px] text-meta font-semibold"
                :class="r.rank === 1 ? 'bg-momo text-brand-deep' : r.rank ? 'bg-brand-soft text-brand' : 'text-muted'">
            {{ r.rank ?? '—' }}<span class="sr-only">{{ r.rank ? '' : t('no vote yet', 'pas encore de vote') }}</span>
          </span>
          <SignTile v-if="p.pick === 'department'" icon="building" tone="soft" />
          <Avatar v-else :name="r.label" :photo="photoOf(r.value)" size="sm" />
          <span class="min-w-0 flex-1 leading-tight">
            <RouterLink v-if="r.employeeId" :to="`/admin/employes/${r.employeeId}`" class="block truncate font-semibold hover:text-brand hover:underline">{{ r.label }}</RouterLink>
            <span v-else class="block truncate font-semibold">{{ r.label }}</span>
            <span class="block truncate text-meta text-muted">{{ r.sub ?? '—' }}</span>
          </span>
          <span class="hidden h-1 w-16 shrink-0 overflow-hidden rounded-full bg-brand-soft sm:block" aria-hidden="true">
            <span class="block h-full rounded-full bg-brand" :style="{ width: r.share * 100 + '%' }" />
          </span>
          <span class="fig w-16 shrink-0 text-right font-semibold" :class="!r.votes && 'font-normal text-muted'">{{ votesLabel(r.votes) }}</span>
        </li>
      </ol>
      <p v-else class="px-4 py-6 text-body text-muted">{{ t('Nobody is nominated in this category.', 'Personne n’est nommé dans cette catégorie.') }}</p>
      <p v-if="p.more" class="border-t border-line px-4 py-2 text-meta text-muted">{{ t('+ {n} more nominee{s} on the full results', '+ {n} autre{s} nommé{s} dans les résultats complets', { n: p.more, s: pl(p.more) }) }}</p>
    </section>
  </div>
</template>
