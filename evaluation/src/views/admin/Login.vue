<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, refreshSession, session } from '../../lib/api'
import Icon from '../../components/Icon.vue'
import LangToggle from '../../components/LangToggle.vue'
import { t } from '../../lib/i18n'

const route = useRoute()
const router = useRouter()

type Mode = 'login' | 'signup' | 'forgot'
const mode = ref<Mode>('login')
const email = ref('')
const password = ref('')
const password2 = ref('')
const showPw = ref(false)
const busy = ref(false)
const error = ref('')
const notice = ref('')

const validEmail = () => /^\S+@\S+\.\S+$/.test(email.value.trim())
const cleanEmail = () => email.value.trim().toLowerCase()

function switchTo(m: Mode) {
  mode.value = m
  error.value = ''
  notice.value = ''
  password.value = ''
  password2.value = ''
}

async function run(fn: () => Promise<void>) {
  error.value = ''
  notice.value = ''
  busy.value = true
  try { await fn() } catch (e: any) {
    error.value = /rate|seconds/i.test(e?.message ?? '')
      ? t('Too many attempts. Wait a minute, then try again.', 'Trop de tentatives. Patientez une minute puis réessayez.')
      : e?.message || t('Something went wrong, try again.', 'Une erreur est survenue, réessayez.')
  } finally { busy.value = false }
}

const login = () => run(async () => {
  if (!validEmail() || !password.value) throw new Error(t('Enter your email and password.', 'Saisissez votre email et votre mot de passe.'))
  await api.signIn(cleanEmail(), password.value)
  await refreshSession()
  if (session.role) { router.replace((route.query.r as string) || '/admin'); return }
  await api.signOut()
  throw new Error(t('This account has no HR or IT admin access. Ask an IT admin to add you under “Access”.', 'Ce compte n’a pas d’accès RH ou Admin IT. Demandez à un Admin IT de vous ajouter dans « Accès ».'))
})

const signup = () => run(async () => {
  if (!validEmail()) throw new Error(t('Enter a valid email address.', 'Saisissez une adresse email valide.'))
  if (password.value.length < 8) throw new Error(t('The password must be at least 8 characters long.', 'Le mot de passe doit contenir au moins 8 caractères.'))
  if (password.value !== password2.value) throw new Error(t('The two passwords do not match.', 'Les deux mots de passe ne sont pas identiques.'))
  if ((await api.isStaffEmail(cleanEmail())) === false)
    throw new Error(t('This email has no HR or IT admin access. Ask an IT admin to add you under “Access”.', 'Cet email n’a pas d’accès RH ou Admin IT. Demandez à un Admin IT de vous ajouter dans « Accès ».'))
  const { needsConfirmation } = await api.signUp(cleanEmail(), password.value)
  if (needsConfirmation) {
    const e = email.value
    switchTo('login')
    email.value = e
    notice.value = t('Account created. Open the confirmation link sent to {e}, then sign in here.', 'Compte créé. Ouvrez le lien de confirmation envoyé à {e}, puis connectez-vous ici.', { e })
  } else {
    await refreshSession()
    router.replace('/admin')
  }
})

const forgot = () => run(async () => {
  if (!validEmail()) throw new Error(t('Enter your email address.', 'Saisissez votre adresse email.'))
  await api.sendPasswordReset(cleanEmail())
  notice.value = t('If an account exists for {e}, a link to choose a new password has just been sent.', 'Si un compte existe pour {e}, un lien pour choisir un nouveau mot de passe vient d’être envoyé.', { e: email.value.trim() })
})

const title = (m: Mode) => ({ login: t('Sign in', 'Connexion'), signup: t('First sign-in', 'Première connexion'), forgot: t('Forgot password', 'Mot de passe oublié') })[m]
</script>

<template>
  <main class="stage">
    <div class="stage-inner flex flex-col items-center">
      <LangToggle tone="dark" class="absolute right-3 top-3 z-20 sm:right-5 sm:top-5" />

      <!-- the logo and the form, alone in the middle -->
      <section class="relative z-10 flex w-full max-w-[26rem] flex-1 flex-col justify-center px-4 py-16 sm:px-5">
        <div class="flex flex-col items-center text-center">
          <span class="grid size-[84px] place-items-center rounded-[22px] bg-white p-[5px] shadow-[0_14px_30px_-10px_rgb(0_15_40/0.7)]">
            <img src="/img/momo-icon.png" alt="MoMo" width="74" height="74" class="size-full rounded-[17px]" />
          </span>
          <h1 class="mt-4 text-2xl font-extrabold tracking-[-0.01em]">MoMo-HR</h1>
          <template v-if="mode !== 'login'">
            <h2 class="mt-5 text-lg font-bold text-momo">{{ title(mode) }}</h2>
            <p class="mt-1 text-sm text-mist">{{ mode === 'signup'
              ? t('Your email must have been added by an IT admin. Choose your password.', 'Votre email doit avoir été ajouté par un Admin IT. Choisissez votre mot de passe.')
              : t('You will receive a link to choose a new password.', 'Vous recevrez un lien pour choisir un nouveau mot de passe.') }}</p>
          </template>
          <h2 v-else class="sr-only">{{ title(mode) }}</h2>
        </div>

        <form class="mt-8 space-y-4" novalidate @submit.prevent="mode === 'login' ? login() : mode === 'signup' ? signup() : forgot()">
          <div>
            <label for="staff-email" class="text-sm font-semibold">{{ t('Work email', 'Email professionnel') }}</label>
            <input id="staff-email" v-model="email" type="email" autocomplete="username" class="field-dark mt-2 text-[15px] sm:text-lg" :placeholder="t('firstname.lastname@company.com', 'prenom.nom@entreprise.com')" />
          </div>

          <div v-if="mode !== 'forgot'">
            <div class="flex items-baseline justify-between gap-3">
              <label for="staff-pw" class="text-sm font-semibold">{{ t('Password', 'Mot de passe') }}</label>
              <button v-if="mode === 'login'" type="button" class="text-sm font-semibold text-momo underline underline-offset-4" @click="switchTo('forgot')">{{ t('Forgot password?', 'Mot de passe oublié ?') }}</button>
            </div>
            <div class="relative mt-2">
              <input id="staff-pw" v-model="password" :type="showPw ? 'text' : 'password'" class="field-dark pr-12"
                     :autocomplete="mode === 'signup' ? 'new-password' : 'current-password'" :placeholder="mode === 'signup' ? t('At least 8 characters', 'Au moins 8 caractères') : ''" />
              <button type="button" class="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-mist hover:text-white"
                      :aria-label="showPw ? t('Hide password', 'Masquer le mot de passe') : t('Show password', 'Afficher le mot de passe')" @click="showPw = !showPw">
                <Icon name="eye" :size="18" />
              </button>
            </div>
          </div>

          <div v-if="mode === 'signup'">
            <label for="staff-pw2" class="text-sm font-semibold">{{ t('Confirm password', 'Confirmer le mot de passe') }}</label>
            <input id="staff-pw2" v-model="password2" :type="showPw ? 'text' : 'password'" autocomplete="new-password" class="field-dark mt-2" />
          </div>

          <p v-if="error" class="text-sm text-[#ffb3d1]" role="alert">{{ error }}</p>
          <p v-if="notice" class="flex gap-2.5 rounded-xl bg-white/10 p-3.5 text-sm leading-relaxed" role="status">
            <Icon name="mail" :size="18" class="mt-0.5 shrink-0 text-momo" />{{ notice }}
          </p>

          <button class="btn-momo !mt-6 w-full" :disabled="busy">
            <span v-if="busy" class="size-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink" />
            {{ busy ? t('Please wait…', 'Patientez…') : mode === 'login' ? t('Sign in', 'Se connecter') : mode === 'signup' ? t('Create my password', 'Créer mon mot de passe') : t('Send the link', 'Envoyer le lien') }}
          </button>
        </form>

        <p class="mt-5 text-center text-sm text-mist">
          <template v-if="mode === 'login'">
            {{ t('First sign-in?', 'Première connexion ?') }}
            <button type="button" class="font-semibold text-momo underline underline-offset-4" @click="switchTo('signup')">{{ t('Create my password', 'Créer mon mot de passe') }}</button>
          </template>
          <button v-else type="button" class="font-semibold text-momo underline underline-offset-4" @click="switchTo('login')">{{ t('Back to sign-in', 'Retour à la connexion') }}</button>
        </p>

        <p v-if="api.demo" class="mt-8 text-center text-sm leading-relaxed text-mist">
          <strong class="text-white">{{ t('Demo mode', 'Mode démo') }}</strong>{{ t(':', ' :') }}
          <button type="button" class="font-semibold text-momo underline underline-offset-4" @click="email = 'rh@exemple.com'; password = 'demo1234'">rh@exemple.com</button>
          {{ t('or', 'ou') }} <button type="button" class="font-semibold text-momo underline underline-offset-4" @click="email = 'it@exemple.com'; password = 'demo1234'">it@exemple.com</button>,
          {{ t('password', 'mot de passe') }} <strong class="text-white">demo1234</strong>.
        </p>
      </section>

      <RouterLink to="/" class="btn-ghost-light relative z-10 mb-3 py-2 text-sm"><Icon name="arrowLeft" :size="16" />{{ t('Voting page', 'Page de vote') }}</RouterLink>
    </div>
  </main>
</template>
