// The company's departments. Every employee belongs to exactly one, chosen from this list.
export const DEPARTMENTS = [
  'Compliance & Ethics',
  'Risk and Internal Control',
  'EPMO (Enterprise Project Management Office)',
  'BI & Analytics',
  'Products & Services',
  'Technology',
  'Internal Audit',
  'Finance',
  'Operations',
  'Company Secretary & Legal',
  'Channel & Commercial',
  'CEO Office (Direction Générale)',
  'Human Resources',
  'Group Fintech',
] as const

export type Department = (typeof DEPARTMENTS)[number]

export const isDepartment = (v: string | null | undefined): v is Department => !!v && (DEPARTMENTS as readonly string[]).includes(v)

// accents, case, "&" / "and" and spacing do not count when reading a file
const key = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()

// each department answers to its full name, its short name ("EPMO", "CEO Office")
// and the name in brackets ("Enterprise Project Management Office", "Direction Générale")
const ALIASES = new Map<string, Department>()
for (const d of DEPARTMENTS) {
  const m = d.match(/^(.*?)\s*\((.*)\)$/)
  for (const name of m ? [d, m[1], m[2]] : [d]) ALIASES.set(key(name), d)
}
// other names people write in a spreadsheet
const OTHER_NAMES: [string, Department][] = [
  ['HR', 'Human Resources'],
  ['RH', 'Human Resources'],
  ['Ressources Humaines', 'Human Resources'],
  ['Human Ressources', 'Human Resources'],
]
for (const [name, d] of OTHER_NAMES) ALIASES.set(key(name), d)

/** The department a spreadsheet cell means, or null when it is not one of the list. */
export const matchDepartment = (raw: string): Department | null => ALIASES.get(key(raw)) ?? null
