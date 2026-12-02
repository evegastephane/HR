<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, refreshSession, session } from '../../lib/api'
import Icon from '../../components/Icon.vue'
import StageHeader from '../../components/StageHeader.vue'

const route = useRoute()
const router = useRouter()

const step = ref<'email' | 'code'>('email')
const email = ref('')
const code = ref('')
const busy = ref(false)
const error = ref('')
const codeEl = ref<HTMLInputElement | null>(null)

// resend is allowed after 60 s (Supabase rate-limits codes)
const wait = ref(0)
let timer: number | undefined
function startCountdown() {
  wait.value = 60
  clearInterval(timer)
  timer = window.setInterval(() => { if (--wait.value <= 0) clearInterval(timer) }, 1000)
}
onBeforeUnmount(() => clearInterval(timer))

async function sendCode() {
  error.value = ''
  if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) { error.value = 'Saisissez une adresse email valide.'; return }
  busy.value = true
  try {
    await api.sendLoginCode(email.value.trim().toLowerCase())
    step.value = 'code'
    code.value = ''
    startCountdown()
    nextTick(() => codeEl.value?.focus())
  } catch (e: any) {
    error.value = /rate|seconds/i.test(e?.message ?? '')
      ? 'Trop de demandes. Patientez une minute avant de redemander un code.'
      : e?.message || 'Envoi impossible, réessayez.'
  } finally {
    busy.value = false
  }
}

async function verify() {
  error.value = ''
  const c = code.value.replace(/\D/g, '')
  if (c.length < 6) { error.value = 'Saisissez le code reçu par email.'; return }
  busy.value = true
  try {
    await api.verifyLoginCode(email.value.trim().toLowerCase(), c)
    await refreshSession()
    if (session.role) return router.replace((route.query.r as string) || '/admin')
    error.value = 'Cet email n’a pas d’accès RH ou Admin IT. Demandez à un Admin IT de vous l’ajouter.'
    await api.signOut()
  } catch (e: any) {
    error.value = e?.message || 'Vérification impossible, réessayez.'
  } finally {
    busy.value = false
  }
}

function onCodeInput() {
  code.value = code.value.replace(/\D/g, '').slice(0, 8)
  if (code.value.length === 6 || code.value.length === 8) verify()
}
function changeEmail() {
  step.value = 'email'
  error.value = ''
  code.value = ''
}
</script>

<template>
  <main class="stage">
    <div class="stage-inner flex flex-col">
      <StageHeader />
      <section class="relative z-10 mx-auto w-full max-w-md flex-1 px-5 pb-10 pt-4 sm:px-8">
        <h1 class="yellow-title text-4xl leading-none sm:text-5xl">Espace RH</h1>
        <p class="mt-3 text-mist">Accès réservé aux équipes RH et Admin IT.</p>

        <!-- 1. email -->
        <form v-if="step === 'email'" class="mt-8" @submit.prevent="sendCode" novalidate>
          <label for="staff-email" class="text-sm font-semibold">Email professionnel</label>
          <input id="staff-email" v-model="email" type="email" autocomplete="email" class="field-dark mt-2"
                 placeholder="prenom.nom@entreprise.com" />
          <p v-if="error" class="mt-3 text-sm text-[#ffb3d1]" role="alert">{{ error }}</p>
          <button class="btn-momo mt-6 w-full" :disabled="busy">
            {{ busy ? 'Envoi…' : 'Recevoir un code par email' }}
          </button>
          <p v-if="api.demo" class="mt-6 rounded-xl bg-white/10 p-4 text-sm leading-relaxed text-mist">
            <strong class="text-white">Mode démo</strong>&nbsp;: utilisez
            <button type="button" class="font-semibold text-momo underline underline-offset-4" @click="email = 'rh@exemple.com'">rh@exemple.com</button>
            ou <button type="button" class="font-semibold text-momo underline underline-offset-4" @click="email = 'it@exemple.com'">it@exemple.com</button>,
            puis le code <strong class="text-white">123456</strong>.
          </p>
        </form>

        <!-- 2. code -->
        <form v-else class="mt-8" @submit.prevent="verify" novalidate>
          <p class="flex gap-2.5 rounded-xl bg-white/10 p-3.5 text-sm leading-relaxed">
            <Icon name="mail" :size="18" class="mt-0.5 shrink-0 text-momo" />
            <span>Un code de connexion a été envoyé à <strong>{{ email }}</strong>. Il expire au bout d’une heure.</span>
          </p>
          <label for="otp" class="mt-6 block text-sm font-semibold">Code reçu par email</label>
          <input id="otp" ref="codeEl" v-model="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8"
                 placeholder="123456" class="field-dark num mt-2 text-center text-2xl tracking-[0.35em]"
                 :aria-invalid="!!error" @input="onCodeInput" />
          <p v-if="error" class="mt-3 text-sm text-[#ffb3d1]" role="alert">{{ error }}</p>
          <button class="btn-momo mt-6 w-full" :disabled="busy">{{ busy ? 'Vérification…' : 'Se connecter' }}</button>
          <div class="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <button type="button" class="btn-ghost-light -ml-4" @click="changeEmail">Changer d’email</button>
            <button type="button" class="font-semibold text-momo underline underline-offset-4 disabled:text-mist disabled:no-underline"
                    :disabled="wait > 0 || busy" @click="sendCode">
              {{ wait > 0 ? `Renvoyer le code (${wait} s)` : 'Renvoyer le code' }}
            </button>
          </div>
        </form>

        <RouterLink to="/" class="btn-ghost-light -ml-4 mt-8"><Icon name="arrowLeft" />Page de vote</RouterLink>
      </section>
    </div>
  </main>
</template>
