import { reactive } from 'vue'
import { demoBackend } from './demo'
import { firebaseBackend } from './firebase'
import { lang, locale, t } from './i18n'
import type { Criterion, Employee, Nominee, Role, Score, Survey, Vote } from './types'

const env = import.meta.env
export const firebaseProject = env.VITE_FIREBASE_PROJECT_ID as string | undefined

// Firebase when its config is present (Vercel env vars or .env.local), otherwise the local demo
export const api = env.VITE_FIREBASE_API_KEY && firebaseProject
  ? firebaseBackend({
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? `${firebaseProject}.firebaseapp.com`,
      projectId: firebaseProject,
      appId: env.VITE_FIREBASE_APP_ID ?? '',
    })
  : demoBackend()

// ---------- session ---------------------------------------------------

export const session = reactive<{
  ready: boolean; email: string | null; role: Role | null; firstName: string; lastName: string
}>({ ready: false, email: null, role: null, firstName: '', lastName: '' })

export async function refreshSession() {
  session.email = await api.sessionEmail()
  const me = session.email ? await api.myProfile() : null
  session.role = me?.role ?? null
  session.firstName = me?.first_name ?? ''
  session.lastName = me?.last_name ?? ''
  session.ready = true
}

/** "Amina Ngono", or the email until the profile has a name */
export const displayName = () => `${session.firstName} ${session.lastName}`.trim() || session.email || ''
export const roleLabel = (r: Role | null) => (r === 'it' ? t('IT admin', 'Admin IT') : t('HR', 'RH'))
api.onAuthChange(() => { refreshSession() })

// ---------- analytics, computed client-side from raw tables ------------

export interface Snapshot {
  employees: Employee[]
  surveys: Survey[]
  criteria: Criterion[]
  votes: Vote[]
  scores: Score[]
  exclusions: { survey_id: string; employee_id: string }[]
  nominees: Nominee[]
}

export async function loadSnapshot(): Promise<Snapshot> {
  const [employees, surveys, criteria, votes, scores, exclusions, nominees] = await Promise.all([
    api.list('employees'), api.list('surveys'), api.list('criteria'), api.list('votes'), api.list('scores'),
    api.list('survey_exclusions'), api.list('nominees'),
  ])
  surveys.sort((a, b) => b.created_at.localeCompare(a.created_at))
  criteria.sort((a, b) => a.position - b.position)
  votes.sort((a, b) => b.created_at.localeCompare(a.created_at))
  employees.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  return { employees, surveys, criteria, votes, scores, exclusions, nominees }
}

export interface Ranked {
  employee: Employee
  /** cumulative points: every score received is added up */
  points: number
  votes: number
  /** cumulative points per criterion */
  byCriterion: Record<string, number>
}

/** Cumulative points per employee for one quarterly survey (or all of them when surveyId is null). */
export function ranking(s: Snapshot, surveyId: string | null, criterionId: string | null = null): Ranked[] {
  // people HR marked as not eligible in a survey never rank in it
  const excluded = new Set(s.exclusions.map(x => x.survey_id + ':' + x.employee_id))
  const votes = s.votes.filter(v => v.target_employee_id && (!surveyId || v.survey_id === surveyId) && !excluded.has(v.survey_id + ':' + v.target_employee_id))
  const voteById = new Map(votes.map(v => [v.id, v as Vote & { target_employee_id: string }]))
  const acc = new Map<string, { sum: number; n: number; votes: Set<string>; crit: Map<string, number> }>()
  for (const sc of s.scores) {
    const v = voteById.get(sc.vote_id)
    if (!v) continue
    let a = acc.get(v.target_employee_id)
    if (!a) acc.set(v.target_employee_id, (a = { sum: 0, n: 0, votes: new Set(), crit: new Map() }))
    a.votes.add(v.id)
    a.crit.set(sc.criterion_id, (a.crit.get(sc.criterion_id) ?? 0) + sc.stars)
    if (!criterionId || sc.criterion_id === criterionId) { a.sum += sc.stars; a.n++ }
  }
  const empById = new Map(s.employees.map(e => [e.id, e]))
  const out: Ranked[] = []
  for (const [id, a] of acc) {
    const employee = empById.get(id)
    if (!employee || a.n === 0) continue
    const byCriterion: Record<string, number> = {}
    a.crit.forEach((sum, k) => (byCriterion[k] = sum))
    out.push({ employee, points: a.sum, votes: a.votes.size, byCriterion })
  }
  return out.sort((x, y) => y.points - x.points || y.votes - x.votes || x.employee.name.localeCompare(y.employee.name, 'fr'))
}

/** "12 pts" */
export const pts = (n: number) => `${n.toLocaleString(locale())}\u00a0pt${(lang.value === 'fr' ? n > 1 : n !== 1) ? 's' : ''}`

export const fmt = (n: number) => n.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return t('just now', 'à l’instant')
  if (s < 3600) return t('{n} min ago', 'il y a {n} min', { n: Math.floor(s / 60) })
  if (s < 86400) return t('{n} h ago', 'il y a {n} h', { n: Math.floor(s / 3600) })
  if (s < 86400 * 7) return t('{n} d ago', 'il y a {n} j', { n: Math.floor(s / 86400) })
  return new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })
}

export function voteLink(surveyId: string) {
  return `${location.origin}/s/${surveyId}`
}

export function downloadCsv(name: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const blob = new Blob(['﻿' + rows.map(r => r.map(esc).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}
