<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, session, timeAgo } from '../../lib/api'
import type { Role, Staff } from '../../lib/types'
import { attempt, toast } from '../../lib/toast'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import Avatar from '../../components/staff/Avatar.vue'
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
  if (!confirm(t('Remove {r} access from {e}?', 'Retirer l’accès {r} de {e} ?', { r: label(s.role), e: s.email }))) return
  if (await attempt(() => api.remove('staff', { email: s.email }), t('Access removed', 'Accès retiré'))) load()
}
</script>

<template>
  <div>
    <PageHeader :title="t('Access', 'Accès')">
      <template #description>
        <template v-if="session.role === 'it'">{{ t('As an IT admin, you manage HR and IT admin access.', 'En tant qu’Admin IT, vous gérez les accès RH et Admin IT.') }}</template>
        <template v-else>{{ t('HR can add or remove IT admins. HR access is managed by IT.', 'Les RH peuvent ajouter ou retirer des Admin IT. Les accès RH sont gérés par l’IT.') }}</template>
        {{ t('The person then signs in with “First sign-in” to create their password.', 'La personne se connecte ensuite via « Première connexion » pour créer son mot de passe.') }}
      </template>
    </PageHeader>

    <form class="panel mt-6 flex flex-col gap-3 p-5 sm:flex-row sm:items-end" @submit.prevent="add">
      <label class="flex-1 text-[0.8125rem] font-medium">Email
        <input v-model="email" type="email" class="field mt-1.5" :placeholder="t('firstname.lastname@company.com', 'prenom.nom@entreprise.com')" />
      </label>
      <label class="text-[0.8125rem] font-medium">{{ t('Role', 'Rôle') }}
        <select v-model="role" class="field mt-1.5 sm:w-40">
          <option v-for="r in roles" :key="r" :value="r">{{ label(r) }}</option>
        </select>
      </label>
      <button class="btn-primary"><Icon name="plus" :size="15" />{{ t('Give access', 'Donner l’accès') }}</button>
    </form>

    <section class="panel mt-6 overflow-x-auto">
      <StateError v-if="error" class="m-4" :message="error" @retry="load" />
      <div v-else-if="loading" class="h-40 animate-pulse bg-paper" />
      <table v-else class="table-x">
        <thead><tr><th>Email</th><th>{{ t('Role', 'Rôle') }}</th><th class="hidden sm:table-cell">{{ t('Added by', 'Ajouté par') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="s in staff" :key="s.email">
            <td><span class="flex items-center gap-2.5 font-medium"><Avatar :name="s.email" size="sm" /><span class="truncate">{{ s.email }}</span><span v-if="s.email === session.email" class="text-xs font-normal text-muted">{{ t('(you)', '(vous)') }}</span></span></td>
            <td><span class="inline-flex h-6 items-center rounded-full px-2 text-xs font-medium" :class="s.role === 'it' ? 'bg-wash text-navy' : 'bg-[#fff3c4] text-[#5c4600]'">{{ label(s.role) }}</span></td>
            <td class="hidden text-muted sm:table-cell">{{ s.added_by ?? '—' }} · {{ timeAgo(s.created_at) }}</td>
            <td class="text-right">
              <button v-if="canManage(s.role) && s.email !== session.email" class="btn-icon hover:text-bad"
                      :aria-label="t('Remove {e}', 'Retirer {e}', { e: s.email })" @click="remove(s)"><Icon name="trash" :size="16" /></button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
