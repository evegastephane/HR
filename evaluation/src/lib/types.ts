export type Role = 'rh' | 'it'

export interface Employee {
  id: string
  name: string
  email: string
  department: string | null
  active: boolean
  created_at: string
}

export interface Survey {
  id: string
  title: string
  active: boolean
  starts_at: string
  ends_at: string | null
  created_at: string
  closed_at: string | null
}

export interface Criterion {
  id: string
  survey_id: string
  label: string
  description: string | null
  position: number
}

export interface Vote {
  id: string
  survey_id: string
  voter_employee_id: string
  target_employee_id: string
  created_at: string
}

export interface Score {
  vote_id: string
  criterion_id: string
  stars: number
}

export interface Staff {
  email: string
  role: Role
  added_by: string | null
  created_at: string
}

export interface AuditEntry {
  id: number
  actor: string | null
  action: string
  entity: string
  details: Record<string, unknown> | null
  at: string
}

export interface Tables {
  employees: Employee
  surveys: Survey
  criteria: Criterion
  votes: Vote
  scores: Score
  survey_exclusions: { survey_id: string; employee_id: string }
  staff: Staff
  audit_log: AuditEntry
  settings: { key: string; value: string | null }
}
export type TableName = keyof Tables

export interface PublicSurvey {
  id: string
  title: string
  active: boolean
  not_started?: boolean
  starts_at?: string
  ends_at?: string | null
  criteria: { id: string; label: string; description: string | null }[]
}

export type VoterCheck =
  | { ok: true; name: string }
  | { ok: false; reason: 'survey' | 'closed' | 'notyet' | 'unknown' | 'already'; name?: string }

export interface SubmitResult {
  ok: boolean
  reason?: string
}

/** Everything the UI needs from a backend. Implemented by Supabase and by the local demo. */
export interface Backend {
  demo: boolean
  // voter (no account)
  activeSurvey(): Promise<string | null>
  surveyPublic(id: string): Promise<PublicSurvey | null>
  checkVoter(survey: string, email: string): Promise<VoterCheck>
  searchEmployees(survey: string, email: string, q: string): Promise<{ id: string; name: string; department: string | null }[]>
  submitVote(survey: string, email: string, target: string, scores: { criterion_id: string; stars: number }[]): Promise<SubmitResult>
  // staff
  list<T extends TableName>(table: T): Promise<Tables[T][]>
  insert<T extends TableName>(table: T, rows: Partial<Tables[T]>[]): Promise<Tables[T][]>
  update<T extends TableName>(table: T, key: Partial<Tables[T]>, patch: Partial<Tables[T]>): Promise<void>
  remove<T extends TableName>(table: T, key: Partial<Tables[T]>): Promise<void>
  // auth
  signIn(email: string, password: string): Promise<void>
  /** first login: create the account's password (email confirmation link sent by Supabase) */
  signUp(email: string, password: string): Promise<{ needsConfirmation: boolean }>
  sendPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>
  /** null when the check is unavailable */
  isStaffEmail(email: string): Promise<boolean | null>
  onPasswordRecovery(cb: () => void): void
  sessionEmail(): Promise<string | null>
  myRole(): Promise<Role | null>
  signOut(): Promise<void>
  onAuthChange(cb: () => void): void
}
