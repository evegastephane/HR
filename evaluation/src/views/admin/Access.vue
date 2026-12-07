<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, session, timeAgo } from '../../lib/api'
import type { Role, Staff } from '../../lib/types'
import { attempt, toast } from '../../lib/toast'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import Avatar from '../../components/staff/Avatar.vue'
import ConfirmAction from '../../components/staff/ConfirmAction.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import { t } from '../../lib/i18n'

const staff = ref<Staff[]>([])
const loading = ref(true)
const email = ref('')
const role = ref<Role>('it')

// RH manage Admin IT; Admin IT manage everyone.
const canManage = (r: Role) => session.role === 'it' || r === 'it'
const roles = computed(() => (session.role === 'it' ? (['rh', 'it'] as Role[]) : (['it'] as Role[])))
const label = (r: Role) => (r === 'it' ? t('IT admin', 'Admin IT') : t('HR', 'RH'))

const error = ref('')
const nameOf = (s: Staff) => `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim()
async function load() {
  try {
    staff.value = (await api.list('staff')).sort((a, b) => a.role.localeCompare(b.role) || a.email.localeCompare(b.email))
    error.value = ''
  } catch (e: any) {
    error.value = e?.message || t('Network error.', 'Erreur réseau.')
  } finally {
    loading.value = false
  }
}
onMounted(load)

async function add() {
  const e = email.value.trim().toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(e)) return toast(t('Invalid email.', 'Email invalide.'), 'bad')
  if (await attempt(() => api.insert('staff', [{ email: e, role: role.value, added_by: session.email }]), t('{r} access given to {e}', 'Accès {r} donné à {e}', { r: label(role.value), e }))) {
    email.value = ''
    load()
  }
}
async function remove(s: Staff) {
  if (await attempt(() => api.remove('staff', { email: s.email }), t('Access removed', 'Accès retiré'))) load()
}
</script>

<template>
  <div>
    <PageHeader :title="t('Access', 'Accès')" icon="key">
      <template #description>
        <template v-if="session.role === 'it'">{{ t('You manage HR and IT admin access.', 'Vous gérez les accès RH et Admin IT.') }}</template>
        <template v-else>{{ t('HR can add or remove IT admins; HR access is managed by IT.', 'Les RH ajoutent ou retirent des Admin IT ; les accès RH sont gérés par l’IT.') }}</template>
        {{ t('The person then creates their password with “First sign-in”.', 'La personne crée ensuite son mot de passe via « Première connexion ».') }}
      </template>
    </PageHeader>

    <section class="panel mt-5">
      <div class="panel-head"><h2 class="h-sec">{{ t('Give access', 'Donner un accès') }}</h2></div>
      <form class="flex flex-col gap-3 p-4 sm:flex-row sm:items-end" @submit.prevent="add">
        <label class="lbl flex-1">{{ t('Work email', 'Email professionnel') }}
          <input v-model="email" type="email" autocomplete="off" class="field mt-1.5 font-normal" :placeholder="t('firstname.lastname@company.com', 'prenom.nom@entreprise.com')" />
        </label>
        <label class="lbl">{{ t('Role', 'Rôle') }}
          <select v-model="role" class="field mt-1.5 block font-normal sm:w-40">
            <option v-for="r in roles" :key="r" :value="r">{{ label(r) }}</option>
          </select>
        </label>
        <button class="btn-primary"><Icon name="plus" :size="15" />{{ t('Give access', 'Donner l’accès') }}</button>
      </form>
    </section>

    <section class="panel mt-4 overflow-hidden">
      <div class="panel-head">
        <h2 class="h-sec">{{ t('People with access', 'Personnes ayant accès') }} <span class="fig ml-1 font-medium text-muted">{{ staff.length }}</span></h2>
      </div>
      <StateError v-if="error" class="m-4" :message="error" @retry="load" />
      <div v-else-if="loading" class="space-y-2 p-4" aria-busy="true"><div v-for="n in 3" :key="n" class="skel h-9" /></div>
      <div v-else class="overflow-x-auto">
        <table class="table-x">
          <thead><tr><th>{{ t('Person', 'Personne') }}</th><th>{{ t('Role', 'Rôle') }}</th><th class="hidden sm:table-cell">{{ t('Added by', 'Ajouté par') }}</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            <tr v-for="s in staff" :key="s.email" class="hover:bg-subtle">
              <td>
                <span class="flex items-center gap-2.5">
                  <Avatar :name="nameOf(s) || s.email" size="sm" />
                  <span class="min-w-0 leading-tight">
                    <span class="block truncate font-semibold">{{ nameOf(s) || s.email }}<span v-if="s.email === session.email" class="ml-1.5 text-meta font-normal text-muted">{{ t('(you)', '(vous)') }}</span></span>
                    <span v-if="nameOf(s)" class="block truncate text-meta text-muted">{{ s.email }}</span>
                  </span>
                </span>
              </td>
              <td><span class="pill" :class="s.role === 'it' ? 'bg-brand text-white' : 'bg-brand-soft text-brand'">{{ label(s.role) }}</span></td>
              <td class="hidden text-meta text-muted sm:table-cell">{{ s.added_by ?? '—' }} · {{ timeAgo(s.created_at) }}</td>
              <td class="text-right">
                <ConfirmAction v-if="canManage(s.role) && s.email !== session.email"
                               :title="t('Remove this access?', 'Retirer cet accès ?')"
                               :text="t('{e} will no longer be able to open the {r} console.', '{e} ne pourra plus ouvrir la console {r}.', { e: s.email, r: label(s.role) })"
                               :confirm-label="t('Remove', 'Retirer')" @confirm="remove(s)">
                  <template #default="{ ask, open }">
                    <button type="button" class="btn-icon hover:bg-bad-soft hover:text-bad" :aria-expanded="open" :aria-label="t('Remove {e}', 'Retirer {e}', { e: s.email })" :title="t('Remove', 'Retirer')" @click="ask"><Icon name="trash" :size="16" /></button>
                  </template>
                </ConfirmAction>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
