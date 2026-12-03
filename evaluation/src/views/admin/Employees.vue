<script setup lang="ts">
import Papa from 'papaparse'
import { readSheet } from 'read-excel-file/browser'
import { computed, ref } from 'vue'
import { api, pts, ranking } from '../../lib/api'
import { attempt, toast } from '../../lib/toast'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import Avatar from '../../components/staff/Avatar.vue'

const { data, loading, error, reload } = useSnapshot()
const q = ref('')
const avg = computed(() => new Map(ranking(data.value, null).map(r => [r.employee.id, r])))
const list = computed(() => {
  const n = q.value.trim().toLowerCase()
  return data.value.employees.filter(e => !n || `${e.name} ${e.email} ${e.department ?? ''}`.toLowerCase().includes(n))
})

// ---- manual add
const form = ref({ name: '', email: '', department: '' })
const adding = ref(false)
async function add() {
  const { name, email, department } = form.value
  if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) return toast('Nom et email valide requis.', 'bad')
  adding.value = true
  if (await attempt(() => api.insert('employees', [{ name: name.trim(), email: email.trim().toLowerCase(), department: department.trim() || null }]), `${name.trim()} ajouté`)) {
    form.value = { name: '', email: '', department: '' }
    await reload()
  }
  adding.value = false
}

// ---- import CSV / Google Sheets
type Row = { name: string; email: string; department: string | null; issue?: string }
const preview = ref<Row[] | null>(null)
const sheetUrl = ref('')
const importing = ref(false)
const tab = ref<'manual' | 'import'>('manual')

function normalise(rows: Record<string, string>[]): Row[] {
  const pick = (r: Record<string, string>, keys: string[]) => {
    const k = Object.keys(r).find(k => keys.includes(k.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')))
    return k ? String(r[k] ?? '').trim() : ''
  }
  const existing = new Set(data.value.employees.map(e => e.email.toLowerCase()))
  const seen = new Set<string>()
  return rows.map(r => {
    let name = pick(r, ['nom', 'name', 'nom complet', 'full name', 'employe', 'employee'])
    const first = pick(r, ['prenom', 'first name', 'firstname'])
    if (first && name && !name.includes(first)) name = `${first} ${name}`
    else if (first && !name) name = first
    const email = pick(r, ['email', 'e-mail', 'mail', 'adresse email', 'courriel']).toLowerCase()
    const department = pick(r, ['departement', 'service', 'department', 'direction', 'equipe']) || null
    let issue: string | undefined
    if (!name) issue = 'Nom manquant'
    else if (!/^\S+@\S+\.\S+$/.test(email)) issue = 'Email invalide'
    else if (existing.has(email)) issue = 'Déjà enregistré'
    else if (seen.has(email)) issue = 'En double'
    seen.add(email)
    return { name, email, department, issue }
  }).filter(r => r.name || r.email)
}

function parse(text: string) {
  const res = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true })
  const rows = normalise(res.data)
  if (!rows.length) return toast('Aucune ligne trouvée. La 1re ligne doit contenir les colonnes « Nom » et « Email ».', 'bad')
  preview.value = rows
}
async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file && /\.xlsx$/i.test(file.name)) {
    // Excel: first sheet, first row = column titles
    try {
      const sheet = await readSheet(file)
      const [head = [], ...body] = sheet.map(row => row.map(c => (c == null ? '' : String(c))))
      const rows = normalise(body.map(cells => Object.fromEntries(head.map((h, i) => [h, cells[i] ?? '']))))
      if (!rows.length) toast('Aucune ligne trouvée. La 1re ligne doit contenir les colonnes « Nom » et « Email ».', 'bad')
      else preview.value = rows
    } catch {
      toast('Fichier Excel illisible. Enregistrez-le en .xlsx ou en CSV UTF-8 et réessayez.', 'bad')
    }
  } else if (file && /\.xls$/i.test(file.name)) {
    toast('Ancien format .xls non pris en charge : enregistrez le fichier en .xlsx ou en CSV.', 'bad')
  } else if (file) file.text().then(parse)
  ;(e.target as HTMLInputElement).value = ''
}
async function fromSheet() {
  const m = sheetUrl.value.match(/\/spreadsheets\/d\/([\w-]+)/)
  if (!m) return toast('Collez le lien d’une feuille Google Sheets.', 'bad')
  const gid = sheetUrl.value.match(/[#&?]gid=(\d+)/)?.[1] ?? '0'
  importing.value = true
  try {
    const r = await fetch(`https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`)
    if (!r.ok) throw new Error()
    parse(await r.text())
  } catch {
    toast('Lecture impossible. Dans Sheets : Partager → « Tous les utilisateurs disposant du lien », ou exportez en CSV.', 'bad')
  } finally {
    importing.value = false
  }
}
const valid = computed(() => preview.value?.filter(r => !r.issue) ?? [])
async function confirmImport() {
  importing.value = true
  if (await attempt(() => api.insert('employees', valid.value.map(({ name, email, department }) => ({ name, email, department }))),
    `${valid.value.length} employé${valid.value.length > 1 ? 's' : ''} importé${valid.value.length > 1 ? 's' : ''}`)) {
    preview.value = null
    sheetUrl.value = ''
    await reload()
  }
  importing.value = false
}

// ---- edit any employee in place
const editId = ref<string | null>(null)
const draft = ref({ name: '', email: '', department: '' })
function startEdit(e: { id: string; name: string; email: string; department: string | null }) {
  editId.value = e.id
  draft.value = { name: e.name, email: e.email, department: e.department ?? '' }
}
async function saveEdit() {
  const { name, email, department } = draft.value
  if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) return toast('Nom et email valide requis.', 'bad')
  if (await attempt(() => api.update('employees', { id: editId.value! }, { name: name.trim(), email: email.trim().toLowerCase(), department: department.trim() || null }), 'Modifications enregistrées')) {
    editId.value = null
    reload()
  }
}

async function toggle(id: string, active: boolean) {
  if (await attempt(() => api.update('employees', { id }, { active: !active }), active ? 'Employé désactivé' : 'Employé réactivé')) reload()
}
async function del(id: string, name: string) {
  if (!confirm(`Supprimer ${name} ? Ses votes donnés et reçus seront aussi supprimés.`)) return
  if (await attempt(() => api.remove('employees', { id }), `${name} supprimé`)) reload()
}
</script>

<template>
  <div>
    <PageHeader title="Employés" :description="`${data.employees.length} au total · ${data.employees.filter(e => e.active).length} peuvent voter`" />

    <!-- add / import -->
    <section class="panel mt-6">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 class="h-sec">Ajouter des employés</h2>
        <div class="inline-flex rounded-lg bg-paper p-1" role="tablist" aria-label="Méthode">
          <button v-for="t in [['manual', 'Un par un'], ['import', 'Importer une liste']] as const" :key="t[0]" role="tab"
                  :aria-selected="tab === t[0]" @click="tab = t[0]"
                  class="h-7 rounded-md px-3 text-[0.8125rem] font-medium transition"
                  :class="tab === t[0] ? 'bg-white text-ink shadow-[0_1px_2px_rgb(13_27_42_/_0.12)]' : 'text-muted hover:text-ink'">{{ t[1] }}</button>
        </div>
      </div>

      <form v-if="tab === 'manual'" class="grid gap-3 p-5 sm:grid-cols-[1fr_1.2fr_1fr_auto] sm:items-end" @submit.prevent="add">
        <label class="text-[0.8125rem] font-medium">Nom complet<input v-model="form.name" class="field mt-1.5" placeholder="Amina Ngono" /></label>
        <label class="text-[0.8125rem] font-medium">Email<input v-model="form.email" type="email" class="field mt-1.5" placeholder="amina.ngono@entreprise.com" /></label>
        <label class="text-[0.8125rem] font-medium">Service <span class="font-normal text-muted">(facultatif)</span><input v-model="form.department" class="field mt-1.5" placeholder="Finance" /></label>
        <button class="btn-primary" :disabled="adding"><Icon name="plus" :size="15" />Ajouter</button>
      </form>

      <div v-else class="p-5">
        <div v-if="!preview" class="grid gap-4 md:grid-cols-2">
          <label class="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#c9d0d9] px-4 py-7 text-center transition hover:border-navy/50 hover:bg-subtle">
            <Icon name="upload" :size="22" class="text-navy" />
            <span class="font-medium">Choisir un fichier Excel ou CSV</span>
            <span class="text-xs text-muted">.xlsx ou .csv · colonnes Nom, Email, Service</span>
            <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="sr-only" @change="onFile" />
          </label>
          <form class="flex flex-col justify-center gap-2 rounded-xl border border-line bg-subtle p-4" @submit.prevent="fromSheet">
            <label class="text-[0.8125rem] font-medium" for="sheet">Lien Google Sheets</label>
            <input id="sheet" v-model="sheetUrl" class="field" placeholder="https://docs.google.com/spreadsheets/d/…" />
            <button class="btn-quiet self-start" :disabled="importing || !sheetUrl">{{ importing ? 'Lecture…' : 'Lire la feuille' }}</button>
            <p class="text-xs text-muted">La feuille doit être partagée «&nbsp;Tous les utilisateurs disposant du lien&nbsp;».</p>
          </form>
          <p class="text-xs leading-relaxed text-muted md:col-span-2">
            Colonnes reconnues&nbsp;: <strong>Nom</strong> (ou Prénom + Nom), <strong>Email</strong>, et facultativement <strong>Service</strong>.
            Modèle à remplir&nbsp;: <a href="/modele-employes.xlsx" download class="font-medium text-navy underline underline-offset-2">Excel</a>
            ou <a href="/modele-employes.csv" download class="font-medium text-navy underline underline-offset-2">CSV</a>
            (le fichier .xlsx s’importe directement).
          </p>
        </div>

        <div v-else>
          <p class="text-sm">
            <strong class="num">{{ valid.length }}</strong> ligne{{ valid.length > 1 ? 's' : '' }} prête{{ valid.length > 1 ? 's' : '' }} à importer
            <span v-if="preview.length - valid.length" class="text-muted"> · {{ preview.length - valid.length }} ignorée{{ preview.length - valid.length > 1 ? 's' : '' }}</span>
          </p>
          <div class="mt-3 max-h-72 overflow-auto rounded-xl border border-line">
            <table class="table-x">
              <thead class="sticky top-0 bg-white"><tr><th>Nom</th><th>Email</th><th>Service</th><th></th></tr></thead>
              <tbody>
                <tr v-for="(r, i) in preview" :key="i" :class="r.issue ? 'text-muted' : ''">
                  <td class="font-medium">{{ r.name || '—' }}</td><td>{{ r.email || '—' }}</td><td>{{ r.department ?? '' }}</td>
                  <td class="text-right"><span v-if="r.issue" class="inline-flex h-6 items-center rounded-full bg-bad/10 px-2 text-xs font-medium text-bad">{{ r.issue }}</span>
                    <Icon v-else name="check" :size="16" class="ml-auto text-ok" /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="mt-4 flex gap-2">
            <button class="btn-primary" :disabled="!valid.length || importing" @click="confirmImport">Importer {{ valid.length }}</button>
            <button class="btn-quiet" @click="preview = null">Annuler</button>
          </div>
        </div>
      </div>
    </section>

    <!-- list -->
    <section class="panel mt-6 overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 class="h-sec">Liste <span class="num ml-1 font-normal text-muted">{{ list.length }}</span></h2>
        <div class="relative w-full max-w-xs">
          <Icon name="search" :size="16" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input v-model="q" type="search" class="field pl-9" placeholder="Nom, email ou service" aria-label="Rechercher un employé" />
        </div>
      </div>
      <StateError v-if="error" class="m-4" :message="error" @retry="reload" />
      <div v-else-if="loading" class="h-48 animate-pulse bg-paper" />
      <div v-else class="overflow-x-auto">
        <table class="table-x">
          <thead><tr><th>Nom</th><th class="hidden xl:table-cell">Email</th><th class="hidden sm:table-cell">Service</th><th class="text-right">Points</th><th class="text-right">Actions</th></tr></thead>
          <tbody>
            <template v-for="e in list" :key="e.id">
            <tr v-if="editId === e.id" class="bg-wash/60">
              <td colspan="5" class="py-4">
                <form class="grid gap-2 sm:grid-cols-[1fr_1.2fr_1fr_auto_auto] sm:items-end" @submit.prevent="saveEdit" @keydown.esc="editId = null">
                  <label class="text-xs font-medium">Nom<input v-model="draft.name" class="field mt-1" autofocus /></label>
                  <label class="text-xs font-medium">Email<input v-model="draft.email" type="email" class="field mt-1" /></label>
                  <label class="text-xs font-medium">Service<input v-model="draft.department" class="field mt-1" placeholder="—" /></label>
                  <button class="btn-primary"><Icon name="check" :size="15" />Enregistrer</button>
                  <button type="button" class="btn-quiet" @click="editId = null">Annuler</button>
                </form>
              </td>
            </tr>
            <tr v-else class="transition-colors hover:bg-subtle" :class="!e.active && 'opacity-60'">
              <td>
                <div class="flex items-center gap-2.5">
                  <Avatar :name="e.name" size="sm" />
                  <div class="min-w-0">
                    <RouterLink :to="`/admin/employes/${e.id}`" class="font-medium hover:text-navy">{{ e.name }}</RouterLink>
                    <span v-if="!e.active" class="ml-2 inline-flex h-5 items-center rounded-full bg-line px-1.5 text-[0.6875rem] font-medium text-muted">Inactif</span>
                    <span class="block truncate text-xs text-muted xl:hidden">{{ e.email }}</span>
                  </div>
                </div>
              </td>
              <td class="hidden text-muted xl:table-cell">{{ e.email }}</td>
              <td class="hidden text-muted sm:table-cell">{{ e.department ?? '—' }}</td>
              <td class="num text-right">
                <template v-if="avg.get(e.id)"><span class="font-semibold">{{ pts(avg.get(e.id)!.points) }}</span><span class="hidden text-xs text-muted sm:inline"> ({{ avg.get(e.id)!.votes }} vote{{ avg.get(e.id)!.votes > 1 ? 's' : '' }})</span></template>
                <span v-else class="text-muted">—</span>
              </td>
              <td class="whitespace-nowrap text-right">
                <button class="btn-icon" :aria-label="`Modifier ${e.name}`" title="Modifier" @click="startEdit(e)"><Icon name="edit" :size="16" /></button>
                <button class="h-8 rounded-md px-2 text-xs font-medium text-muted transition hover:bg-subtle hover:text-ink" @click="toggle(e.id, e.active)">{{ e.active ? 'Désactiver' : 'Réactiver' }}</button>
                <button class="btn-icon hover:text-bad" :aria-label="`Supprimer ${e.name}`" title="Supprimer" @click="del(e.id, e.name)"><Icon name="trash" :size="16" /></button>
              </td>
            </tr>
            </template>
            <tr v-if="!list.length"><td colspan="5" class="py-10 text-center text-muted">{{ q ? 'Aucun employé ne correspond.' : 'Aucun employé. Ajoutez-en un ou importez une liste.' }}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
