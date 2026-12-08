export type Role = 'rh' | 'it'

export interface Employee {
  id: string
  name: string
  email: string
  department: string | null
  active: boolean
  created_at: string
}

/** quarterly: one colleague rated 1–5 per criterion, points add up.
 *  annual: one choice per category among HR's nominees (people or departments), 1 vote = 1 point. */
export type SurveyKind = 'quarterly' | 'annual'
/** what a voter picks in an annual category */
export type PickKind = 'person' | 'department'

export interface Survey {
  id: string
  title: string
  /** missing on surveys created before annual surveys existed: quarterly */
  kind?: SurveyKind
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
  /** annual surveys: the criteria are the award categories */
  pick?: PickKind | null
}

/** annual surveys: who (employee id) or which department (its name) HR nominated in a category */
export interface Nominee {
  survey_id: string
  criterion_id: string
  value: string
}

export interface Vote {
  id: string
  survey_id: string
  voter_employee_id: string
  /** quarterly: the colleague rated. null on annual votes */
  target_employee_id: string | null
  /** annual: category id -> employee id or department name */
  picks?: Record<string, string> | null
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
  /** set by the person in Settings > Profile */
  first_name?: string | null
  last_name?: string | null
  added_by: string | null
  created_at: string
}

/** the signed-in staff member */
export interface MyProfile {
  role: Role
  first_name: string | null
  last_name: string | null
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
  nominees: Nominee
  staff: Staff
  audit_log: AuditEntry
  settings: { key: string; value: string | null }
}
export type TableName = keyof Tables

export interface PublicOption { value: string; label: string; sub: string | null }

export interface PublicCriterion {
  id: string
  label: string
  description: string | null
  /** annual only */
  pick?: PickKind
  options?: PublicOption[]
}

export interface PublicSurvey {
  id: string
  title: string
  kind: SurveyKind
  active: boolean
  not_started?: boolean
  starts_at?: string
  ends_at?: string | null
  criteria: PublicCriterion[]
}

export type VoterCheck =
  | { ok: true; name: string; id: string; department: string | null }
  | { ok: false; reason: 'survey' | 'closed' | 'notyet' | 'unknown' | 'already'; name?: string }

export interface SubmitResult {
  ok: boolean
  reason?: string
}

/** Everything the UI needs from a backend. Implemented by Firebase and by the local demo. */
export interface Backend {
  demo: boolean
  // voter (no account)
  activeSurvey(): Promise<string | null>
  surveyPublic(id: string): Promise<PublicSurvey | null>
  checkVoter(survey: string, email: string): Promise<VoterCheck>
  searchEmployees(survey: string, email: string, q: string): Promise<{ id: string; name: string; department: string | null }[]>
  submitVote(survey: string, email: string, target: string, scores: { criterion_id: string; stars: number }[]): Promise<SubmitResult>
  /** annual survey: one pick per category (category id -> employee id or department name) */
  submitPicks(survey: string, email: string, picks: Record<string, string>): Promise<SubmitResult>
  /** annual survey: the nominees' photos (employee id -> small JPEG data URL); people without one are left out */
  photos(ids: string[]): Promise<Record<string, string>>
  // staff
  list<T extends TableName>(table: T): Promise<Tables[T][]>
  insert<T extends TableName>(table: T, rows: Partial<Tables[T]>[]): Promise<Tables[T][]>
  update<T extends TableName>(table: T, key: Partial<Tables[T]>, patch: Partial<Tables[T]>): Promise<void>
  remove<T extends TableName>(table: T, key: Partial<Tables[T]>): Promise<void>
  /** set an employee's photo, or remove it with null */
  setPhoto(employeeId: string, data: string | null): Promise<void>
  // auth
  signIn(email: string, password: string): Promise<void>
  /** first login: create the account's password (an email confirmation link is sent) */
  signUp(email: string, password: string): Promise<{ needsConfirmation: boolean }>
  sendPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>
  /** null when the check is unavailable */
  isStaffEmail(email: string): Promise<boolean | null>
  onPasswordRecovery(cb: () => void): void
  sessionEmail(): Promise<string | null>
  /** role and name of the signed-in staff member, null when not staff */
  myProfile(): Promise<MyProfile | null>
  signOut(): Promise<void>
  onAuthChange(cb: () => void): void
}
