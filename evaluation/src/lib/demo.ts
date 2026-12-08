// Local demo backend: same behaviour as the Firebase backend, stored in localStorage.
// Used automatically when VITE_FIREBASE_API_KEY is not set, so the app can be tried right away.
import type { Backend, Role, TableName, Tables } from './types'
import { t } from './i18n'
import { surveyStatus } from './status'
import { isAnnual, picksValid, publicCategories } from './annual'

const KEY = 'hrday-demo-v1'
const SESSION = 'hrday-demo-session'
// nominee photos live apart from the tables: employee id -> data URL
const PHOTOS = 'hrday-demo-photos'
const readPhotos = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(PHOTOS) ?? '{}') } catch { return {} }
}

type DB = { [K in TableName]: Tables[K][] }

const uid = () => crypto.randomUUID()
const now = (offsetMin = 0) => new Date(Date.now() - offsetMin * 60000).toISOString()

function seed(): DB {
  const people = [
    ['Amina Ngono', 'Finance'], ['Jean-Paul Mbarga', 'Technology'], ['Clarisse Fotso', 'CEO Office (Direction Générale)'],
    ['Patrick Essomba', 'Channel & Commercial'], ['Nadège Tchoua', 'Products & Services'], ['Samuel Atangana', 'Technology'],
    ['Linda Kamga', 'Operations'], ['Hervé Nkoulou', 'Finance'], ['Sandrine Ewane', 'Company Secretary & Legal'],
    ['Boris Tchakounté', 'Channel & Commercial'], ['Mireille Abena', 'BI & Analytics'], ['Franck Owona', 'Operations'],
  ]
  const employees = people.map(([name, department], i) => ({
    id: uid(), name, department, active: true, created_at: now(5000 - i),
    email: name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '.') + '@exemple.com',
  }))
  const survey = { id: 'demo', title: 'Fintech HR Day 2026', kind: 'quarterly' as const, active: true, starts_at: now(3000), ends_at: now(-7 * 1440), created_at: now(3000), closed_at: null }
  const labels: [string, string][] = [
    ['Ponctualité', 'Arrive à l’heure, respecte les délais.'],
    ['Respect', 'Courtois et attentif avec chacun.'],
    ['Esprit d’équipe', 'Aide les autres, partage ce qu’il sait.'],
    ['Communication', 'S’exprime clairement, écoute.'],
    ['Fiabilité', 'On peut compter sur lui ou elle.'],
    ['Initiative', 'Propose, agit sans attendre qu’on demande.'],
  ]
  const criteria = labels.map(([label, description], position) => ({ id: uid(), survey_id: 'demo', label, description, position }))
  const votes: Tables['votes'][] = []
  const scores: Tables['scores'][] = []
  // a few sample votes so the dashboards have something to show
  const pairs = [[0, 3], [1, 3], [2, 6], [4, 3], [5, 6], [6, 0], [7, 1]]
  pairs.forEach(([v, t], i) => {
    const id = uid()
    votes.push({ id, survey_id: 'demo', voter_employee_id: employees[v].id, target_employee_id: employees[t].id, created_at: now(400 - i * 37) })
    criteria.forEach((c, j) => scores.push({ vote_id: id, criterion_id: c.id, stars: 3 + ((i + j + t) % 3) }))
  })
  return {
    employees, surveys: [survey], criteria, votes, scores, survey_exclusions: [], nominees: [],
    staff: [
      { email: 'rh@exemple.com', role: 'rh', added_by: 'démo', created_at: now(6000) },
      { email: 'it@exemple.com', role: 'it', added_by: 'démo', created_at: now(6000) },
    ],
    audit_log: [], settings: [{ key: 'event_title', value: 'Fintech HR Day' }],
  }
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { survey_exclusions: [], nominees: [], ...JSON.parse(raw) }
  } catch { /* corrupted: reseed */ }
  const db = seed()
  localStorage.setItem(KEY, JSON.stringify(db))
  return db
}

const matches = (row: any, key: Record<string, unknown>) =>
  Object.entries(key).every(([k, v]) => row[k] === v)

export function demoBackend(): Backend {
  let db = load()
  const listeners: (() => void)[] = []
  const save = () => localStorage.setItem(KEY, JSON.stringify(db))
  const me = () => localStorage.getItem(SESSION)
  let logId = db.audit_log.reduce((m, e) => Math.max(m, e.id), 0)
  const log = (action: string, entity: string, details: any) => {
    db.audit_log.push({ id: ++logId, actor: me(), action, entity, details, at: now() })
  }
  const LOCKED = () => t('This survey has already received votes: it can no longer be edited, only closed.', 'Ce sondage a déjà reçu des votes : il ne peut plus être modifié, seulement clôturé.')
  const hasVotes = (sid: string) => db.votes.some(v => v.survey_id === sid)
  const guard = (table: TableName, rows: any[], patch?: any) => {
    if (table === 'criteria' || table === 'survey_exclusions' || table === 'nominees') {
      if (rows.some(r => hasVotes(r.survey_id))) throw new Error(LOCKED())
    }
    if (table === 'surveys' && patch && ('title' in patch || 'starts_at' in patch) && rows.some(r => hasVotes(r.id))) throw new Error(LOCKED())
  }
  const findVoter = (email: string) =>
    db.employees.find(e => e.active && e.email.toLowerCase() === email.trim().toLowerCase())

  const backend: Backend = {
    demo: true,

    async activeSurvey() {
      db = load()
      return [...db.surveys].filter(s => surveyStatus(s) === 'open').sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.id ?? null
    },
    async surveyPublic(id) {
      const s = db.surveys.find(s => s.id === id)
      if (!s) return null
      const crit = db.criteria.filter(c => c.survey_id === id).sort((a, b) => a.position - b.position)
      const criteria = isAnnual(s)
        ? publicCategories(crit, db.nominees.filter(n => n.survey_id === id), new Map(db.employees.map(e => [e.id, e])))
        : crit.map(({ id, label, description }) => ({ id, label, description }))
      return { id: s.id, title: s.title, kind: s.kind ?? 'quarterly', active: surveyStatus(s) === 'open', not_started: surveyStatus(s) === 'scheduled', starts_at: s.starts_at, ends_at: s.ends_at, criteria }
    },
    async checkVoter(survey, email) {
      const s = db.surveys.find(s => s.id === survey)
      if (!s) return { ok: false, reason: 'survey' }
      if (surveyStatus(s) === 'closed') return { ok: false, reason: 'closed' }
      if (surveyStatus(s) === 'scheduled') return { ok: false, reason: 'notyet' }
      const e = findVoter(email)
      if (!e) return { ok: false, reason: 'unknown' }
      if (db.votes.some(v => v.survey_id === survey && v.voter_employee_id === e.id)) return { ok: false, reason: 'already', name: e.name }
      return { ok: true, name: e.name, id: e.id, department: e.department }
    },
    async searchEmployees(survey, email, q) {
      if (!(await backend.checkVoter(survey, email)).ok) return []
      const needle = q.trim().toLowerCase()
      return db.employees
        .filter(e => e.active && e.email.toLowerCase() !== email.trim().toLowerCase())
        .filter(e => needle.length >= 2 && e.name.toLowerCase().includes(needle))
        .filter(e => !db.survey_exclusions.some(x => x.survey_id === survey && x.employee_id === e.id))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
        .slice(0, 6)
        .map(({ id, name, department }) => ({ id, name, department }))
    },
    async submitVote(survey, email, target, scores) {
      const check = await backend.checkVoter(survey, email)
      if (!check.ok) return { ok: false, reason: check.reason }
      const voter = findVoter(email)!
      if (isAnnual(db.surveys.find(s => s.id === survey))) return { ok: false, reason: 'survey' }
      if (target === voter.id || db.survey_exclusions.some(x => x.survey_id === survey && x.employee_id === target))
        return { ok: false, reason: 'target' }
      const ids = new Set(db.criteria.filter(c => c.survey_id === survey).map(c => c.id))
      if (scores.length !== ids.size || scores.some(s => !ids.has(s.criterion_id) || s.stars < 1 || s.stars > 5))
        return { ok: false, reason: 'scores' }
      const id = uid()
      db.votes.push({ id, survey_id: survey, voter_employee_id: voter.id, target_employee_id: target, created_at: now() })
      scores.forEach(s => db.scores.push({ vote_id: id, ...s }))
      save()
      return { ok: true }
    },
    async submitPicks(survey, email, picks) {
      const check = await backend.checkVoter(survey, email)
      if (!check.ok) return { ok: false, reason: check.reason }
      const pub = await backend.surveyPublic(survey)
      if (!pub || pub.kind !== 'annual') return { ok: false, reason: 'survey' }
      if (!picksValid(pub.criteria, picks, check)) return { ok: false, reason: 'picks' }
      db.votes.push({ id: uid(), survey_id: survey, voter_employee_id: check.id, target_employee_id: null, picks: { ...picks }, created_at: now() })
      save()
      return { ok: true }
    },

    async photos(ids) {
      const all = readPhotos()
      return Object.fromEntries(ids.filter(id => all[id]).map(id => [id, all[id]]))
    },
    async setPhoto(id, data) {
      const all = readPhotos()
      if (data) all[id] = data
      else delete all[id]
      try {
        localStorage.setItem(PHOTOS, JSON.stringify(all))
      } catch {
        throw new Error(t('The browser storage is full: remove a photo first.', 'Le stockage du navigateur est plein : retirez d’abord une photo.'))
      }
      log(data ? 'update' : 'delete', 'photos', { employee_id: id, name: db.employees.find(e => e.id === id)?.name ?? id })
      save()
    },

    async list(table) {
      db = load()
      return structuredClone(db[table]) as any
    },
    async insert(table, rows) {
      guard(table, rows as any[])
      const created = rows.map(r => {
        const row: any = { ...r }
        if (!['staff', 'scores', 'settings', 'survey_exclusions', 'nominees'].includes(table) && !row.id) row.id = uid()
        if (['employees', 'surveys', 'staff', 'votes'].includes(table) && !row.created_at) row.created_at = now()
        if (table === 'employees') {
          row.active ??= true
          row.department ??= null
          if (db.employees.some(e => e.email.toLowerCase() === String(row.email).toLowerCase()))
            throw new Error(t('The email {e} already exists.', 'L’email {e} existe déjà.', { e: row.email }))
        }
        if (table === 'staff' && db.staff.some(s => s.email === row.email)) throw new Error(t('This access already exists.', 'Cet accès existe déjà.'))
        return row
      })
      ;(db[table] as any[]).push(...created)
      if (!['scores', 'survey_exclusions', 'nominees'].includes(table)) created.forEach(r => log('insert', table, r))
      save()
      return created as any
    },
    async update(table, key, patch) {
      guard(table, (db[table] as any[]).filter(r => matches(r, key as any)), patch)
      if (table === 'employees' && (patch as any).email &&
          db.employees.some(e => e.email.toLowerCase() === String((patch as any).email).toLowerCase() && !matches(e, key as any)))
        throw new Error(t('The email {e} is already used by another employee.', 'L’email {e} est déjà utilisé par un autre employé.', { e: (patch as any).email }))
      ;(db[table] as any[]).forEach(r => {
        if (matches(r, key as any)) { Object.assign(r, patch); log('update', table, r) }
      })
      save()
    },
    async remove(table, key) {
      const rows = db[table] as any[]
      const gone = rows.filter(r => matches(r, key as any))
      guard(table, gone)
      ;(db as any)[table] = rows.filter(r => !matches(r, key as any))
      if (table !== 'survey_exclusions' && table !== 'nominees') gone.forEach(r => log('delete', table, r))
      // cascades like the SQL schema
      for (const r of gone) {
        if (table === 'votes') db.scores = db.scores.filter(s => s.vote_id !== r.id)
        if (table === 'surveys') {
          db.criteria = db.criteria.filter(c => c.survey_id !== r.id)
          db.nominees = db.nominees.filter(n => n.survey_id !== r.id)
          const v = new Set(db.votes.filter(x => x.survey_id === r.id).map(x => x.id))
          db.votes = db.votes.filter(x => !v.has(x.id))
          db.scores = db.scores.filter(s => !v.has(s.vote_id))
        }
        if (table === 'surveys' || table === 'employees')
          db.survey_exclusions = db.survey_exclusions.filter(x => x.survey_id !== r.id && x.employee_id !== r.id)
        if (table === 'criteria') {
          db.scores = db.scores.filter(s => s.criterion_id !== r.id)
          db.nominees = db.nominees.filter(n => n.criterion_id !== r.id)
        }
        if (table === 'employees') {
          const photos = readPhotos()
          if (photos[r.id]) { delete photos[r.id]; localStorage.setItem(PHOTOS, JSON.stringify(photos)) }
          db.nominees = db.nominees.filter(n => n.value !== r.id)
          const v = new Set(db.votes.filter(x => x.voter_employee_id === r.id || x.target_employee_id === r.id).map(x => x.id))
          db.votes = db.votes.filter(x => !v.has(x.id))
          db.scores = db.scores.filter(s => !v.has(s.vote_id))
        }
      }
      save()
    },

    async signIn(email, password) {
      // demo: every staff email works with the password demo1234
      if (password !== 'demo1234') throw new Error(t('Incorrect email or password.', 'Email ou mot de passe incorrect.'))
      localStorage.setItem(SESSION, email.trim().toLowerCase())
      listeners.forEach(l => l())
    },
    async signUp() {
      return { needsConfirmation: true }
    },
    async sendPasswordReset() {},
    async updatePassword() {},
    async isStaffEmail(email) {
      db = load()
      return db.staff.some(s => s.email === email.trim().toLowerCase())
    },
    onPasswordRecovery() {},
    async sessionEmail() {
      return me()
    },
    async myProfile() {
      db = load()
      const s = db.staff.find(s => s.email === me())
      return s ? { role: s.role as Role, first_name: s.first_name ?? null, last_name: s.last_name ?? null } : null
    },
    async signOut() {
      localStorage.removeItem(SESSION)
      listeners.forEach(l => l())
    },
    onAuthChange(cb) {
      listeners.push(cb)
    },
  }
  return backend
}

export function resetDemo() {
  localStorage.removeItem(KEY)
  localStorage.removeItem(PHOTOS)
}
