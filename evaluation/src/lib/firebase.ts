// Firebase backend: Authentication (email + password) and Cloud Firestore.
// Collections mirror the app's tables. Extra public collections let voters work without an account:
//   voters/{email}      -> { employee_id, name, active }   (get by exact email only, never listed)
//   directory/{id}      -> { name, department, active }    (public colleague search, no emails)
//   ballots/{survey_voter} -> marker that someone voted     (public get, no content)
//   photos/{employee id} -> { data, updated_at }            (nominee photo, public get, never listed)
// Votes keep their scores in a `scores` map; the `scores` table is derived from it.
// Security lives in firebase/firestore.rules.
import { initializeApp } from 'firebase/app'
import { watchEffect } from 'vue'
import { lang, t } from './i18n'
import {
  createUserWithEmailAndPassword, getAuth, onAuthStateChanged, sendEmailVerification,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updatePassword,
} from 'firebase/auth'
import {
  collection, deleteDoc, doc, getDoc, getDocs, getFirestore, query, setDoc, where, writeBatch,
  type DocumentReference,
} from 'firebase/firestore'
import { surveyStatus } from './status'
import { picksValid, publicCategories } from './annual'
import type { Backend, Role, TableName } from './types'

export interface FirebaseConfig {
  apiKey: string
  authDomain: string
  projectId: string
  appId: string
}

const LOCKED = () => t('This survey has already received votes: it can no longer be edited, only closed.', 'Ce sondage a déjà reçu des votes : il ne peut plus être modifié, seulement clôturé.')
const now = () => new Date().toISOString()
const lc = (e: string) => e.trim().toLowerCase()

export function firebaseBackend(config: FirebaseConfig): Backend {
  const app = initializeApp(config)
  const auth = getAuth(app)
  // Firebase's own emails (confirmation, password reset) follow the chosen language
  watchEffect(() => { auth.languageCode = lang.value })
  const db = getFirestore(app)
  const authReady = new Promise<void>(res => { const un = onAuthStateChanged(auth, () => { un(); res() }) })

  const col = (t: string) => collection(db, t)
  const ref = (t: string, id: string) => doc(db, t, id)
  const friendly = (e: any): Error => {
    const c = String(e?.code ?? '')
    if (c.includes('permission-denied')) return new Error(t('Action refused: you do not have the required rights.', 'Action refusée : vous n’avez pas les droits nécessaires.'))
    if (c.includes('unavailable') || c.includes('network')) return new Error(t('Could not connect. Check your network.', 'Connexion impossible. Vérifiez votre réseau.'))
    return e instanceof Error ? e : new Error(String(e))
  }

  // ---------- id of a row in each table ----------
  const idOf = (table: TableName, row: any): string | null => {
    if (table === 'staff') return row.email ? lc(row.email) : null
    if (table === 'settings') return row.key ?? null
    if (table === 'survey_exclusions') return row.survey_id && row.employee_id ? `${row.survey_id}_${row.employee_id}` : null
    // a department name may hold characters a document id refuses ("/")
    if (table === 'nominees') return row.survey_id && row.criterion_id && row.value ? `${row.survey_id}_${row.criterion_id}_${encodeURIComponent(row.value)}` : null
    return row.id ?? null
  }

  async function findRefs(table: TableName, key: Record<string, any>): Promise<{ ref: DocumentReference; data: any }[]> {
    const id = idOf(table, key)
    if (id) {
      const snap = await getDoc(ref(table, id))
      return snap.exists() ? [{ ref: snap.ref, data: { id: snap.id, ...snap.data() } }] : []
    }
    const clauses = Object.entries(key).map(([k, v]) => where(k, '==', v))
    const snap = await getDocs(query(col(table), ...clauses))
    return snap.docs.map(d => ({ ref: d.ref, data: { id: d.id, ...d.data() } }))
  }

  async function hasVotes(surveyId: string) {
    const snap = await getDocs(query(col('ballots'), where('survey_id', '==', surveyId)))
    return !snap.empty
  }

  async function log(action: string, entity: TableName | 'photos', details: any) {
    if (entity === 'scores' || entity === 'survey_exclusions' || entity === 'nominees') return
    try {
      await setDoc(doc(col('audit_log')), { actor: auth.currentUser?.email ?? null, action, entity, details: JSON.parse(JSON.stringify(details ?? null)), at: now() })
    } catch { /* the journal must never block the action */ }
  }

  // public mirrors of an employee
  function mirrorEmployee(batch: ReturnType<typeof writeBatch>, e: any) {
    batch.set(ref('directory', e.id), { name: e.name, department: e.department ?? null, active: e.active !== false })
    batch.set(ref('voters', lc(e.email)), { employee_id: e.id, name: e.name, active: e.active !== false })
  }

  let directoryCache: { at: number; rows: any[] } | null = null
  async function directory() {
    if (directoryCache && Date.now() - directoryCache.at < 60_000) return directoryCache.rows
    const snap = await getDocs(col('directory'))
    directoryCache = { at: Date.now(), rows: snap.docs.map(d => ({ id: d.id, ...d.data() })) }
    return directoryCache.rows
  }

  const backend: Backend = {
    demo: false,

    // ================= voter (no account) =================
    async activeSurvey() {
      const snap = await getDocs(query(col('surveys'), where('active', '==', true)))
      const open = snap.docs.map(d => ({ id: d.id, ...d.data() } as any))
        .filter(s => surveyStatus(s) === 'open')
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      return open[0]?.id ?? null
    },

    async surveyPublic(id) {
      const s = await getDoc(ref('surveys', id))
      if (!s.exists()) return null
      const sv = { id: s.id, ...s.data() } as any
      const crit = await getDocs(query(col('criteria'), where('survey_id', '==', id)))
      const rows = crit.docs.map(d => ({ id: d.id, ...d.data() } as any)).sort((a, b) => a.position - b.position)
      let criteria
      if (sv.kind === 'annual') {
        const [nom, dir] = await Promise.all([getDocs(query(col('nominees'), where('survey_id', '==', id))), directory()])
        criteria = publicCategories(rows, nom.docs.map(d => d.data() as any), new Map(dir.map(e => [e.id, e])))
      } else {
        criteria = rows.map(({ id, label, description }) => ({ id, label, description: description ?? null }))
      }
      const st = surveyStatus(sv)
      return { id, title: sv.title, kind: sv.kind ?? 'quarterly', active: st === 'open', not_started: st === 'scheduled', starts_at: sv.starts_at, ends_at: sv.ends_at ?? null, criteria }
    },

    async checkVoter(survey, email) {
      const s = await getDoc(ref('surveys', survey))
      if (!s.exists()) return { ok: false, reason: 'survey' }
      const st = surveyStatus(s.data() as any)
      if (st === 'closed') return { ok: false, reason: 'closed' }
      if (st === 'scheduled') return { ok: false, reason: 'notyet' }
      const v = await getDoc(ref('voters', lc(email)))
      if (!v.exists() || v.data().active === false) return { ok: false, reason: 'unknown' }
      const id = v.data().employee_id as string
      const ballot = await getDoc(ref('ballots', `${survey}_${id}`))
      if (ballot.exists()) return { ok: false, reason: 'already', name: v.data().name }
      // annual surveys need the voter's department: nobody votes for their own
      const department = s.data().kind === 'annual' ? ((await getDoc(ref('directory', id))).data()?.department ?? null) : null
      return { ok: true, name: v.data().name, id, department }
    },

    async searchEmployees(survey, email, q) {
      const needle = q.trim().toLowerCase()
      if (needle.length < 2) return []
      const v = await getDoc(ref('voters', lc(email)))
      if (!v.exists()) return []
      const me = v.data().employee_id
      const [dir, ex] = await Promise.all([directory(), getDocs(query(col('survey_exclusions'), where('survey_id', '==', survey)))])
      const excluded = new Set(ex.docs.map(d => d.data().employee_id))
      return dir
        .filter(e => e.active !== false && e.id !== me && !excluded.has(e.id) && String(e.name).toLowerCase().includes(needle))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        .slice(0, 6)
        .map(e => ({ id: e.id, name: e.name, department: e.department ?? null }))
    },

    async submitPicks(survey, email, picks) {
      const check = await backend.checkVoter(survey, email)
      if (!check.ok) return { ok: false, reason: check.reason }
      const pub = await backend.surveyPublic(survey)
      if (!pub || pub.kind !== 'annual') return { ok: false, reason: 'survey' }
      if (!picksValid(pub.criteria, picks, check)) return { ok: false, reason: 'picks' }
      const id = `${survey}_${check.id}`
      const batch = writeBatch(db)
      batch.set(ref('votes', id), { survey_id: survey, voter_employee_id: check.id, voter_email: lc(email), picks: { ...picks }, created_at: now() })
      batch.set(ref('ballots', id), { survey_id: survey, created_at: now() })
      try {
        await batch.commit()
        return { ok: true }
      } catch (e: any) {
        if (String(e?.code).includes('permission-denied')) {
          const again = await backend.checkVoter(survey, email)
          return { ok: false, reason: again.ok ? 'picks' : again.reason }
        }
        throw friendly(e)
      }
    },

    async photos(ids) {
      const snaps = await Promise.all(ids.map(id => getDoc(ref('photos', id)).catch(() => null)))
      return Object.fromEntries(snaps.flatMap(d => (d?.exists() && typeof d.data().data === 'string' ? [[d.id, d.data().data as string]] : [])))
    },

    async submitVote(survey, email, target, scores) {
      const check = await backend.checkVoter(survey, email)
      if (!check.ok) return { ok: false, reason: check.reason }
      const v = await getDoc(ref('voters', lc(email)))
      const voter = v.data()!.employee_id as string
      if (target === voter) return { ok: false, reason: 'target' }
      const crit = await getDocs(query(col('criteria'), where('survey_id', '==', survey)))
      const ids = new Set(crit.docs.map(d => d.id))
      if (!ids.size || scores.length !== ids.size || scores.some(s => !ids.has(s.criterion_id) || s.stars < 1 || s.stars > 5))
        return { ok: false, reason: 'scores' }
      const id = `${survey}_${voter}`
      const batch = writeBatch(db)
      batch.set(ref('votes', id), {
        survey_id: survey, voter_employee_id: voter, target_employee_id: target, voter_email: lc(email),
        scores: Object.fromEntries(scores.map(s => [s.criterion_id, s.stars])), created_at: now(),
      })
      batch.set(ref('ballots', id), { survey_id: survey, created_at: now() })
      try {
        await batch.commit()
        return { ok: true }
      } catch (e: any) {
        // the rules refuse a second vote (the document already exists)
        if (String(e?.code).includes('permission-denied')) {
          const again = await backend.checkVoter(survey, email)
          return { ok: false, reason: again.ok ? 'target' : again.reason }
        }
        throw friendly(e)
      }
    },

    // ================= staff =================
    async list(table) {
      try {
        if (table === 'scores') {
          const snap = await getDocs(col('votes'))
          return snap.docs.flatMap(d => Object.entries(d.data().scores ?? {})
            .filter(([, s]) => Number.isInteger(s) && (s as number) >= 1 && (s as number) <= 5)
            .map(([criterion_id, stars]) => ({ vote_id: d.id, criterion_id, stars }))) as any
        }
        const snap = await getDocs(col(table))
        return snap.docs.map(d => {
          const data: any = { id: d.id, ...d.data() }
          if (table === 'votes') { delete data.scores; data.target_employee_id ??= null }
          if (table === 'staff') data.email = d.id
          if (table === 'settings') data.key = d.id
          return data
        }) as any
      } catch (e) { throw friendly(e) }
    },

    async insert(table, rows) {
      try {
        if (table === 'criteria' || table === 'survey_exclusions' || table === 'nominees')
          for (const sid of new Set((rows as any[]).map(r => r.survey_id))) if (await hasVotes(sid)) throw new Error(LOCKED())
        const created: any[] = []
        for (const r of rows as any[]) {
          const row: any = { ...r }
          if (['employees', 'surveys', 'staff'].includes(table)) row.created_at ??= now()
          if (table === 'staff') row.email = lc(row.email)
          if (table === 'employees') {
            row.email = lc(row.email)
            row.active ??= true
            row.department ??= null
            if ((await getDoc(ref('voters', row.email))).exists()) throw new Error(t('The email {e} already exists.', 'L’email {e} existe déjà.', { e: row.email }))
          }
          if (table === 'staff' && (await getDoc(ref('staff', row.email))).exists()) throw new Error(t('This access already exists.', 'Cet accès existe déjà.'))
          const id = idOf(table, row) ?? doc(col(table)).id
          const { id: _drop, ...data } = row
          const batch = writeBatch(db)
          batch.set(ref(table, id), data)
          if (table === 'employees') mirrorEmployee(batch, { ...row, id })
          await batch.commit()
          created.push({ ...row, id })
          log('insert', table, { ...row, id })
        }
        if (table === 'employees') directoryCache = null
        return created as any
      } catch (e) { throw friendly(e) }
    },

    async update(table, key, patch) {
      try {
        const hits = await findRefs(table, key as any)
        for (const h of hits) {
          if (table === 'criteria' && await hasVotes(h.data.survey_id)) throw new Error(LOCKED())
          if (table === 'surveys' && ('title' in (patch as any) || 'starts_at' in (patch as any)) && await hasVotes(h.data.id)) throw new Error(LOCKED())
          const p: any = { ...patch }
          if (table === 'employees' && p.email) {
            p.email = lc(p.email)
            if (p.email !== h.data.email && (await getDoc(ref('voters', p.email))).exists())
              throw new Error(t('The email {e} is already used by another employee.', 'L’email {e} est déjà utilisé par un autre employé.', { e: p.email }))
          }
          const batch = writeBatch(db)
          batch.update(h.ref, p)
          if (table === 'employees') {
            const next = { ...h.data, ...p }
            if (p.email && p.email !== h.data.email) batch.delete(ref('voters', lc(h.data.email)))
            mirrorEmployee(batch, next)
          }
          await batch.commit()
          log('update', table, { ...h.data, ...p })
        }
        if (table === 'employees') directoryCache = null
      } catch (e) { throw friendly(e) }
    },

    async remove(table, key) {
      try {
        const hits = await findRefs(table, key as any)
        for (const h of hits) {
          if ((table === 'criteria' || table === 'survey_exclusions' || table === 'nominees') && await hasVotes(h.data.survey_id)) throw new Error(LOCKED())
          const refs: DocumentReference[] = [h.ref]
          if (table === 'votes') refs.push(ref('ballots', h.ref.id))
          if (table === 'surveys') {
            for (const c of ['criteria', 'survey_exclusions', 'nominees', 'votes', 'ballots']) {
              const s = await getDocs(query(col(c), where('survey_id', '==', h.data.id)))
              refs.push(...s.docs.map(d => d.ref))
            }
          }
          if (table === 'employees') {
            refs.push(ref('directory', h.data.id), ref('voters', lc(h.data.email)))
            for (const f of ['voter_employee_id', 'target_employee_id']) {
              const s = await getDocs(query(col('votes'), where(f, '==', h.data.id)))
              s.docs.forEach(d => refs.push(d.ref, ref('ballots', d.id)))
            }
            const ex = await getDocs(query(col('survey_exclusions'), where('employee_id', '==', h.data.id)))
            refs.push(...ex.docs.map(d => d.ref))
            const nom = await getDocs(query(col('nominees'), where('value', '==', h.data.id)))
            refs.push(...nom.docs.map(d => d.ref))
            // rules published before photos existed refuse even the read: then there is no photo to delete
            try { if ((await getDoc(ref('photos', h.data.id))).exists()) refs.push(ref('photos', h.data.id)) } catch { /* none */ }
          }
          // batches hold 500 writes
          for (let i = 0; i < refs.length; i += 450) {
            const batch = writeBatch(db)
            refs.slice(i, i + 450).forEach(r => batch.delete(r))
            await batch.commit()
          }
          log('delete', table, h.data)
        }
        if (table === 'employees') directoryCache = null
      } catch (e) { throw friendly(e) }
    },

    async setPhoto(id, data) {
      try {
        if (data) await setDoc(ref('photos', id), { data, updated_at: now() })
        else await deleteDoc(ref('photos', id))
        const e = await getDoc(ref('employees', id))
        log(data ? 'update' : 'delete', 'photos', { employee_id: id, name: e.data()?.name ?? id })
      } catch (e) { throw friendly(e) }
    },

    // ================= auth =================
    async signIn(email, password) {
      try {
        const cred = await signInWithEmailAndPassword(auth, lc(email), password)
        if (!cred.user.emailVerified) {
          await sendEmailVerification(cred.user, { url: `${location.origin}/admin/connexion` }).catch(() => {})
          await signOut(auth)
          throw Object.assign(new Error(t('Confirm your email first: a confirmation link has just been sent to you again.', 'Confirmez d’abord votre email : un lien de confirmation vient de vous être renvoyé.')), { code: 'unverified' })
        }
      } catch (e: any) {
        const c = String(e?.code ?? '')
        if (c === 'unverified') throw e
        if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found') || c.includes('invalid-email'))
          throw new Error(t('Incorrect email or password.', 'Email ou mot de passe incorrect.'))
        if (c.includes('too-many-requests')) throw new Error(t('Too many attempts. Wait a few minutes, then try again.', 'Trop de tentatives. Patientez quelques minutes puis réessayez.'))
        throw friendly(e)
      }
    },
    async signUp(email, password) {
      try {
        const cred = await createUserWithEmailAndPassword(auth, lc(email), password)
        await sendEmailVerification(cred.user, { url: `${location.origin}/admin/connexion` })
        await signOut(auth)
        return { needsConfirmation: true }
      } catch (e: any) {
        const c = String(e?.code ?? '')
        if (c.includes('email-already-in-use')) throw new Error(t('An account already exists for this email: sign in or use “Forgot password”.', 'Un compte existe déjà pour cet email : connectez-vous ou utilisez « Mot de passe oublié ».'))
        if (c.includes('weak-password')) throw new Error(t('Password too weak: at least 8 characters.', 'Mot de passe trop faible : au moins 8 caractères.'))
        throw friendly(e)
      }
    },
    async sendPasswordReset(email) {
      try {
        await sendPasswordResetEmail(auth, lc(email), { url: `${location.origin}/admin/connexion` })
      } catch (e: any) {
        // never reveal whether an account exists
        if (!String(e?.code ?? '').includes('user-not-found')) throw friendly(e)
      }
    },
    async updatePassword(password) {
      if (!auth.currentUser) throw new Error(t('Session expired, sign in again.', 'Session expirée, reconnectez-vous.'))
      await updatePassword(auth.currentUser, password)
    },
    async isStaffEmail(email) {
      try { return (await getDoc(ref('staff', lc(email)))).exists() } catch { return null }
    },
    onPasswordRecovery() { /* Firebase hosts its own reset page, then returns to /admin/connexion */ },

    async sessionEmail() {
      await authReady
      const u = auth.currentUser
      return u && u.emailVerified ? lc(u.email ?? '') : null
    },
    async myProfile() {
      await authReady
      const e = auth.currentUser?.email
      if (!e || !auth.currentUser?.emailVerified) return null
      try {
        const s = await getDoc(ref('staff', lc(e)))
        if (!s.exists()) return null
        const d = s.data()
        return { role: d.role as Role, first_name: d.first_name ?? null, last_name: d.last_name ?? null }
      } catch { return null }
    },
    async signOut() {
      await signOut(auth)
    },
    onAuthChange(cb) {
      onAuthStateChanged(auth, () => cb())
    },
  }
  return backend
}

