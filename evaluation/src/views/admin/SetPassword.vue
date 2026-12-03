<script setup lang="ts">
// Password change page (kept for signed-in users; Firebase hosts its own reset page for forgotten passwords).
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, refreshSession } from '../../lib/api'
import Icon from '../../components/Icon.vue'
import StageHeader from '../../components/StageHeader.vue'
import { t } from '../../lib/i18n'

const router = useRouter()
const ready = ref<boolean | null>(null)
const password = ref('')
const password2 = ref('')
const busy = ref(false)
const error = ref('')

onMounted(async () => {
  api.onPasswordRecovery(() => (ready.value = true))
  await new Promise(r => setTimeout(r, 600))
  if (ready.value === null) ready.value = !!(await api.sessionEmail())
})

async function save() {
  error.value = ''
  if (password.value.length < 8) { error.value = t('The password must be at least 8 characters long.', 'Le mot de passe doit contenir au moins 8 caractères.'); return }
  if (password.value !== password2.value) { error.value = t('The two passwords do not match.', 'Les deux mots de passe ne sont pas identiques.'); return }
  busy.value = true
  try {
    await api.updatePassword(password.value)
    await refreshSession()
    router.replace('/admin')
  } catch (e: any) {
    error.value = e?.message || t('Could not save, try again.', 'Enregistrement impossible, réessayez.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="stage">
    <div class="stage-inner flex flex-col">
      <StageHeader />
      <section class="relative z-10 mx-auto w-full max-w-md flex-1 px-5 pb-10 pt-4 sm:px-8">
        <h1 class="yellow-title text-4xl leading-none sm:text-5xl">{{ t('HR space', 'Espace RH') }}</h1>
        <div class="mt-8 rounded-2xl bg-[#00243f]/65 p-5 sm:p-6">
          <h2 class="text-xl font-bold">{{ t('New password', 'Nouveau mot de passe') }}</h2>
          <p v-if="ready === null" class="mt-4 text-mist">{{ t('Checking the link…', 'Vérification du lien…') }}</p>
          <template v-else-if="!ready">
            <p class="mt-2 text-mist">{{ t('This link has expired or was already used. Request a new one from the sign-in page.', 'Ce lien a expiré ou a déjà été utilisé. Redemandez-en un depuis la page de connexion.') }}</p>
            <RouterLink to="/admin/connexion" class="btn-momo mt-5 w-full">{{ t('Back to sign-in', 'Retour à la connexion') }}</RouterLink>
          </template>
          <form v-else class="mt-5 space-y-4" novalidate @submit.prevent="save">
            <div>
              <label for="new-pw" class="text-sm font-semibold">{{ t('New password', 'Nouveau mot de passe') }}</label>
              <input id="new-pw" v-model="password" type="password" autocomplete="new-password" class="field-dark mt-2" :placeholder="t('At least 8 characters', 'Au moins 8 caractères')" />
            </div>
            <div>
              <label for="new-pw2" class="text-sm font-semibold">{{ t('Confirm', 'Confirmer') }}</label>
              <input id="new-pw2" v-model="password2" type="password" autocomplete="new-password" class="field-dark mt-2" />
            </div>
            <p v-if="error" class="text-sm text-[#ffb3d1]" role="alert">{{ error }}</p>
            <button class="btn-momo w-full" :disabled="busy">{{ busy ? t('Saving…', 'Enregistrement…') : t('Save and sign in', 'Enregistrer et me connecter') }}</button>
          </form>
        </div>
        <RouterLink to="/admin/connexion" class="btn-ghost-light -ml-4 mt-6"><Icon name="arrowLeft" />{{ t('Sign in', 'Connexion') }}</RouterLink>
      </section>
    </div>
  </main>
</template>
