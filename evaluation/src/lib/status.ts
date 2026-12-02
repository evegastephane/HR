import type { Survey } from './types'

export type SurveyStatus = 'scheduled' | 'open' | 'closed'

/** open = active, started, not past its end date. */
export function surveyStatus(s: Pick<Survey, 'active' | 'starts_at' | 'ends_at'>, at = Date.now()): SurveyStatus {
  if (!s.active || (s.ends_at && new Date(s.ends_at).getTime() <= at)) return 'closed'
  if (s.starts_at && new Date(s.starts_at).getTime() > at) return 'scheduled'
  return 'open'
}

export const STATUS_LABEL: Record<SurveyStatus, string> = { scheduled: 'Programmé', open: 'Ouvert', closed: 'Clôturé' }

export function fmtDate(iso: string | null | undefined, withTime = true) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('fr-FR', withTime
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'long', year: 'numeric' })
}
