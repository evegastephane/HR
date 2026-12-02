import { createClient } from '@supabase/supabase-js'
import type { Backend, Role, TableName } from './types'

export function supabaseBackend(url: string, key: string): Backend {
  const sb = createClient(url, key)

  const fail = (error: { message: string } | null) => {
    if (error) throw new Error(error.message)
  }

  const match = (q: any, key: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(key)) q = q.eq(k, v)
    return q
  }

  return {
    demo: false,

    async activeSurvey() {
      const { data, error } = await sb.rpc('active_survey')
      fail(error)
      return (data as string) ?? null
    },
    async surveyPublic(id) {
      const { data, error } = await sb.rpc('survey_public', { p_survey: id })
      fail(error)
      return data ?? null
    },
    async checkVoter(survey, email) {
      const { data, error } = await sb.rpc('check_voter', { p_survey: survey, p_email: email })
      fail(error)
      return data
    },
    async searchEmployees(survey, email, q) {
      const { data, error } = await sb.rpc('search_employees', { p_survey: survey, p_email: email, p_query: q })
      fail(error)
      return data ?? []
    },
    async submitVote(survey, email, target, scores) {
      const { data, error } = await sb.rpc('submit_vote', {
        p_survey: survey, p_email: email, p_target: target, p_scores: scores,
      })
      fail(error)
      return data
    },

    async list(table: TableName) {
      // pages of 1000 so larger companies still get every row
      const out: any[] = []
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from(table).select('*').range(from, from + 999)
        fail(error)
        out.push(...(data ?? []))
        if (!data || data.length < 1000) break
      }
      return out
    },
    async insert(table, rows) {
      const { data, error } = await sb.from(table).insert(rows as any).select()
      fail(error)
      return (data ?? []) as any
    },
    async update(table, key, patch) {
      const { error } = await match(sb.from(table).update(patch as any), key as any)
      fail(error)
    },
    async remove(table, key) {
      const { error } = await match(sb.from(table).delete(), key as any)
      fail(error)
    },

    async sendLoginCode(email) {
      // the "Magic Link" email template must contain {{ .Token }} (see README)
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })
      fail(error)
    },
    async verifyLoginCode(email, code) {
      const { error } = await sb.auth.verifyOtp({ email, token: code, type: 'email' })
      if (error) throw new Error(/expired|invalid/i.test(error.message) ? 'Code incorrect ou expiré.' : error.message)
    },
    async sessionEmail() {
      const { data } = await sb.auth.getSession()
      return data.session?.user.email ?? null
    },
    async myRole() {
      const { data, error } = await sb.rpc('my_role')
      if (error) return null
      return (data as Role) ?? null
    },
    async signOut() {
      await sb.auth.signOut()
    },
    onAuthChange(cb) {
      sb.auth.onAuthStateChange(() => cb())
    },
  }
}
