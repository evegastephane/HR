// Annual survey: one choice per award category, among the people (or departments) HR nominated.
// 1 vote = 1 point. Shared by the voting page, both backends and the HR pages.
import type { Snapshot } from './api'
import { pl, t } from './i18n'
import type { Criterion, Nominee, PickKind, PublicCriterion, PublicOption, Survey } from './types'

export const isAnnual = (s: Pick<Survey, 'kind'> | null | undefined) => s?.kind === 'annual'
export const pickOf = (c: { pick?: PickKind | null }): PickKind => (c.pick === 'department' ? 'department' : 'person')

/** where a new annual survey starts: the four awards of the MMC End of Year Rewards poster */
export const POSTER_CATEGORIES: { label: string; pick: PickKind }[] = [
  { label: 'One MTN Champion', pick: 'person' },
  { label: 'Human First Ambassador', pick: 'person' },
  { label: 'Employee of the Year', pick: 'person' },
  { label: 'Team Excellence', pick: 'department' },
]
/** the Firestore rules accept at most this many picks in one vote */
export const MAX_CATEGORIES = 10
/** a category needs a real choice */
export const MIN_NOMINEES = 2

type Person = { name: string; department: string | null; active?: boolean }

/** The public form of an annual survey's categories, with the nominees each one offers. */
export function publicCategories(criteria: Criterion[], nominees: Nominee[], people: Map<string, Person>): PublicCriterion[] {
  return [...criteria].sort((a, b) => a.position - b.position).map(c => {
    const pick = pickOf(c)
    const options: PublicOption[] = nominees.filter(n => n.criterion_id === c.id).flatMap(n => {
      if (pick === 'department') return [{ value: n.value, label: n.value, sub: null }]
      const p = people.get(n.value)
      return p && p.active !== false ? [{ value: n.value, label: p.name, sub: p.department ?? null }] : []
    }).sort((a, b) => a.label.localeCompare(b.label, 'fr'))
    return { id: c.id, label: c.label, description: c.description ?? null, pick, options }
  })
}

/** What one voter may pick in a category: never themselves, never their own department. */
export function optionsFor(c: PublicCriterion, voter: { id: string; department: string | null }): PublicOption[] {
  return (c.options ?? []).filter(o => (c.pick === 'department' ? o.value !== voter.department : o.value !== voter.id))
}

/** Exactly one valid pick in every category that offers this voter a choice, and nothing else. */
export function picksValid(categories: PublicCriterion[], picks: Record<string, string>, voter: { id: string; department: string | null }) {
  const ids = new Set(categories.map(c => c.id))
  if (Object.keys(picks).some(k => !ids.has(k))) return false
  return categories.every(c => {
    const options = optionsFor(c, voter)
    const p = picks[c.id]
    return options.length ? options.some(o => o.value === p) : p === undefined
  })
}

// ---------- results, for the HR pages ----------

export interface Tally {
  value: string
  label: string
  sub: string | null
  /** set for person categories, to link to the employee page */
  employeeId: string | null
  votes: number
}
export interface CategoryResult {
  category: Criterion
  pick: PickKind
  rows: Tally[]
  /** valid votes counted in this category */
  votes: number
}

/** Votes per nominee in each category. A pick that breaks the rules (self, own department, not nominated) never counts. */
export function annualResults(s: Snapshot, surveyId: string): CategoryResult[] {
  const people = new Map(s.employees.map(e => [e.id, e]))
  const deptSize = new Map<string, number>()
  s.employees.forEach(e => e.active && e.department && deptSize.set(e.department, (deptSize.get(e.department) ?? 0) + 1))
  const votes = s.votes.filter(v => v.survey_id === surveyId && v.picks)
  return s.criteria.filter(c => c.survey_id === surveyId).sort((a, b) => a.position - b.position).map(c => {
    const pick = pickOf(c)
    const noms = s.nominees.filter(n => n.survey_id === surveyId && n.criterion_id === c.id)
    const counts = new Map(noms.map(n => [n.value, 0]))
    let total = 0
    for (const v of votes) {
      const value = v.picks![c.id]
      if (value === undefined || !counts.has(value)) continue
      if (pick === 'person' ? value === v.voter_employee_id : people.get(v.voter_employee_id)?.department === value) continue
      counts.set(value, counts.get(value)! + 1)
      total++
    }
    const rows: Tally[] = noms.map(n => {
      const votes = counts.get(n.value) ?? 0
      if (pick === 'department') {
        const size = deptSize.get(n.value) ?? 0
        return { value: n.value, label: n.value, sub: t('{n} employee{s}', '{n} employé{s}', { n: size, s: pl(size) }), employeeId: null, votes }
      }
      const e = people.get(n.value)
      return { value: n.value, label: e?.name ?? t('Deleted employee', 'Employé supprimé'), sub: e?.department ?? null, employeeId: e ? n.value : null, votes }
    }).sort((a, b) => b.votes - a.votes || a.label.localeCompare(b.label, 'fr'))
    return { category: c, pick, rows, votes: total }
  })
}

/** Rank with ties sharing a place: 1, 1, 3. */
export const rankAt = (rows: { votes: number }[], i: number) => 1 + rows.filter(r => r.votes > rows[i].votes).length

/** "Amina Ngono" for a person pick, the department's name otherwise */
export function pickLabel(s: Snapshot, c: Criterion, value: string) {
  if (pickOf(c) === 'department') return value
  return s.employees.find(e => e.id === value)?.name ?? t('Deleted employee', 'Employé supprimé')
}

export const votesLabel = (n: number) => t('{n} vote{s}', '{n} vote{s}', { n, s: pl(n) })
