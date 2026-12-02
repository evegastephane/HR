<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, refreshSession, session } from '../../lib/api'
import Icon from '../../components/Icon.vue'
import StageHeader from '../../components/StageHeader.vue'

const route = useRoute()
const router = useRouter()
const email = ref('')
const sent = ref(false)
const busy = ref(false)
const error = ref('')

async function submit() {
  error.value = ''
  if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { error.value = 'Saisissez une adresse email valide.'; return }
  busy.value = true
  try {
    await api.sendLoginLink(email.value.trim())
    if (api.demo) {
      await refreshSession()
      if (session.role) return router.replace((route.query.r as string) || '/admin')
      error.value = 'Cet email n’a pas d’accès RH ou IT.'
      await api.signOut()
    } else {
      sent.value = true
    }
  } catch (e: any) {
    error.value = e.message || 'Envoi impossible, réessayez.'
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
        <h1 class="yellow-title text-4xl leading-none sm:text-5xl">Espace RH</h1>
        <p class="mt-3 text-mist">Accès réservé aux équipes RH et Admin IT.</p>

        <div v-if="sent" class="mt-8 rounded-2xl bg-white/10 p-5" role="status">
          <Icon name="mail" class="text-momo" :size="28" />
          <p class="mt-3 text-lg font-bold">Vérifiez votre boîte mail</p>
          <p class="mt-1 text-mist">Un lien de connexion a été envoyé à <strong class="text-white">{{ email }}</strong>. Ouvrez-le sur cet appareil.</p>
          <button class="btn-ghost-light -ml-4 mt-3" @click="sent = false">Utiliser un autre email</button>
        </div>

        <form v-else class="mt-8" @submit.prevent="submit" novalidate>
          <label for="staff-email" class="text-sm font-semibold">Email professionnel</label>
          <input id="staff-email" v-model="email" type="email" autocomplete="email" class="field-dark mt-2"
                 placeholder="prenom.nom@entreprise.com" />
          <p v-if="error" class="mt-3 text-sm text-[#ffb3d1]" role="alert">{{ error }}</p>
          <button class="btn-momo mt-6 w-full" :disabled="busy">
            {{ busy ? 'Envoi…' : api.demo ? 'Se connecter' : 'Recevoir un lien de connexion' }}
          </button>
          <p v-if="api.demo" class="mt-6 rounded-xl bg-white/10 p-4 text-sm leading-relaxed text-mist">
            <strong class="text-white">Mode démo</strong> (Supabase pas encore configuré)&nbsp;:
            connectez-vous avec <button type="button" class="font-semibold text-momo underline underline-offset-4" @click="email = 'rh@exemple.com'">rh@exemple.com</button>
            ou <button type="button" class="font-semibold text-momo underline underline-offset-4" @click="email = 'it@exemple.com'">it@exemple.com</button>.
          </p>
        </form>
        <RouterLink to="/" class="btn-ghost-light -ml-4 mt-8"><Icon name="arrowLeft" />Page de vote</RouterLink>
      </section>
    </div>
  </main>
</template>
