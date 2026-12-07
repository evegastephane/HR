<script setup lang="ts">
import Papa from 'papaparse'
import { readSheet } from 'read-excel-file/browser'
import { computed, ref } from 'vue'
import { api, pts, ranking } from '../../lib/api'
import { DEPARTMENTS, isDepartment, matchDepartment } from '../../lib/departments'
import { attempt, toast } from '../../lib/toast'
import { useSnapshot } from '../../lib/useSnapshot'
import Icon from '../../components/Icon.vue'
import StateError from '../../components/StateError.vue'
import Avatar from '../../components/staff/Avatar.vue'
import ConfirmAction from '../../components/staff/ConfirmAction.vue'
import PageHeader from '../../components/staff/PageHeader.vue'
import Segmented from '../../components/staff/Segmented.vue'
import SignTile from '../../components/staff/SignTile.vue'
import { pl, t } from '../../lib/i18n'

const { data, loading, error, reload } = useSnapshot()
const q = ref('')
const avg = computed(() => new Map(ranking(data.value, null).map(r => [r.employee.id, r])))
const list = computed(() => {
  const n = q.value.trim().toLowerCase()
  return data.value.employees.filter(e => (!toFix.value || !isDepartment(e.department)) && (!n || `${e.name} ${e.email} ${e.department ?? ''}`.toLowerCase().includes(n)))
})
// people recorded before the department list, or with a department outside it
const unplaced = computed(() => data.value.employees.filter(e => !isDepartment(e.department)).length)
const toFix = ref(false)
const deptError = t('Choose the department.', 'Choisissez le département.')

// ---- manual add
const form = ref({ name: '', email: '', department: '' })
const adding = ref(false)
async function add() {
  const { name, email, department } = form.value
  if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) return toast(t('Name and a valid email are required.', 'Nom et email valide requis.'), 'bad')
  if (!isDepartment(department)) return toast(deptError, 'bad')
  adding.value = true
  if (await attempt(() => api.insert('employees', [{ name: name.trim(), email: email.trim().toLowerCase(), department }]), t('{n} added', '{n} ajouté', { n: name.trim() }))) {
    form.value = { name: '', email: '', department: '' }
    await reload()
  }
  adding.value = false
}

// ---- import CSV / Google Sheets
type Row = { name: string; email: string; department: string | null; raw: string; issue?: string }
const preview = ref<Row[] | null>(null)
const sheetUrl = ref('')
const importing = ref(false)
const tab = ref<'manual' | 'import'>('manual')
const TABS = computed(() => [{ value: 'manual' as const, label: t('One by one', 'Un par un') }, { value: 'import' as const, label: t('Import a list', 'Importer une liste') }])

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
    const raw = pick(r, ['departement', 'service', 'department', 'direction', 'equipe', 'departement / service'])
    const department = matchDepartment(raw)
    let issue: string | undefined
    if (!name) issue = t('Missing name', 'Nom manquant')
    else if (!/^\S+@\S+\.\S+$/.test(email)) issue = t('Invalid email', 'Email invalide')
    else if (!raw) issue = t('Missing department', 'Département manquant')
    else if (!department) issue = t('Department not in the list', 'Département hors liste')
    else if (existing.has(email)) issue = t('Already registered', 'Déjà enregistré')
    else if (seen.has(email)) issue = t('Duplicate', 'En double')
    seen.add(email)
    return { name, email, department, raw, issue }
  }).filter(r => r.name || r.email)
}

function parse(text: string) {
  const res = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true })
  const rows = normalise(res.data)
  if (!rows.length) return toast(t('No rows found. The first row must contain the “Name” and “Email” columns.', 'Aucune ligne trouvée. La 1re ligne doit contenir les colonnes « Nom » et « Email ».'), 'bad')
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
      if (!rows.length) toast(t('No rows found. The first row must contain the “Name” and “Email” columns.', 'Aucune ligne trouvée. La 1re ligne doit contenir les colonnes « Nom » et « Email ».'), 'bad')
      else preview.value = rows
    } catch {
      toast(t('Unreadable Excel file. Save it as .xlsx or UTF-8 CSV and try again.', 'Fichier Excel illisible. Enregistrez-le en .xlsx ou en CSV UTF-8 et réessayez.'), 'bad')
    }
  } else if (file && /\.xls$/i.test(file.name)) {
    toast(t('The old .xls format is not supported: save the file as .xlsx or CSV.', 'Ancien format .xls non pris en charge : enregistrez le fichier en .xlsx ou en CSV.'), 'bad')
  } else if (file) file.text().then(parse)
  ;(e.target as HTMLInputElement).value = ''
}
async function fromSheet() {
  const m = sheetUrl.value.match(/\/spreadsheets\/d\/([\w-]+)/)
  if (!m) return toast(t('Paste the link of a Google Sheets file.', 'Collez le lien d’une feuille Google Sheets.'), 'bad')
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
    t('{n} employee{s} imported', '{n} employé{s} importé{s}', { n: valid.value.length, s: pl(valid.value.length) }))) {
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
  draft.value = { name: e.name, email: e.email, department: isDepartment(e.department) ? e.department : '' }
  draftWas.value = isDepartment(e.department) ? '' : e.department ?? ''
}
// a department typed before the list existed, shown so HR knows what to pick
const draftWas = ref('')
async function saveEdit() {
  const { name, email, department } = draft.value
  if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) return toast(t('Name and a valid email are required.', 'Nom et email valide requis.'), 'bad')
  if (!isDepartment(department)) return toast(deptError, 'bad')
  if (await attempt(() => api.update('employees', { id: editId.value! }, { name: name.trim(), email: email.trim().toLowerCase(), department }), t('Changes saved', 'Modifications enregistrées'))) {
    editId.value = null
    reload()
  }
}

async function toggle(id: string, active: boolean) {
  if (await attempt(() => api.update('employees', { id }, { active: !active }), active ? t('Employee deactivated', 'Employé désactivé') : t('Employee reactivated', 'Employé réactivé'))) reload()
}
async function del(id: string, name: string) {
  if (await attempt(() => api.remove('employees', { id }), t('{n} deleted', '{n} supprimé', { n: name }))) reload()
}
</script>

<template>
  <div>
    <PageHeader :title="t('Employees', 'Employés')" icon="users"
                :description="t('{a} in total · {b} can vote', '{a} au total · {b} peuvent voter', { a: data.employees.length, b: data.employees.filter(e => e.active).length })" />

    <!-- add / import -->
    <section class="panel mt-5">
      <div class="panel-head">
        <h2 class="h-sec">{{ t('Add employees', 'Ajouter des employés') }}</h2>
        <Segmented id="add-method" v-model="tab" :label="t('Method', 'Méthode')" :options="TABS" />
      </div>

      <form v-if="tab === 'manual'" class="grid gap-3 p-4 sm:grid-cols-[1fr_1.2fr_1fr_auto] sm:items-end" @submit.prevent="add">
        <label class="lbl">{{ t('Full name', 'Nom complet') }}<input v-model="form.name" class="field mt-1.5 font-normal" autocomplete="off" placeholder="Amina Ngono" /></label>
        <label class="lbl">Email<input v-model="form.email" type="email" class="field mt-1.5 font-normal" autocomplete="off" placeholder="amina.ngono@company.com" /></label>
        <label class="lbl">{{ t('Department', 'Département') }}
          <select v-model="form.department" required class="field mt-1.5 font-normal" :class="!form.department && 'text-muted'">
            <option value="" disabled>{{ t('Choose…', 'Choisir…') }}</option>
            <option v-for="d in DEPARTMENTS" :key="d" :value="d" class="text-ink">{{ d }}</option>
          </select>
        </label>
        <button class="btn-primary" :disabled="adding"><Icon name="plus" :size="15" />{{ adding ? t('Adding…', 'Ajout…') : t('Add', 'Ajouter') }}</button>
      </form>

      <div v-else>
        <div v-if="!preview">
          <div class="grid divide-y divide-line md:grid-cols-2 md:divide-x md:divide-y-0">
          <label class="group flex cursor-pointer items-center gap-3 p-4 transition-colors duration-150 hover:bg-subtle focus-within:bg-subtle focus-within:ring-2 focus-within:ring-inset focus-within:ring-brand">
            <SignTile icon="upload" tone="blue" size="md" />
            <span class="min-w-0 leading-snug">
              <span class="block font-semibold group-hover:text-brand-deep">{{ t('Choose an Excel or CSV file', 'Choisir un fichier Excel ou CSV') }}</span>
              <span class="block text-meta text-muted">{{ t('.xlsx or .csv · Name, Email and Department columns', '.xlsx ou .csv · colonnes Nom, Email et Département') }}</span>
            </span>
            <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="sr-only" @change="onFile" />
          </label>
          <form class="flex flex-col gap-2 p-4" @submit.prevent="fromSheet">
            <label class="lbl" for="sheet">{{ t('Google Sheets link', 'Lien Google Sheets') }}</label>
            <div class="flex gap-2">
              <input id="sheet" v-model="sheetUrl" class="field min-w-0 flex-1" placeholder="https://docs.google.com/spreadsheets/d/…" />
              <button class="btn-quiet" :disabled="importing || !sheetUrl">{{ importing ? t('Reading…', 'Lecture…') : t('Read', 'Lire') }}</button>
            </div>
            <p class="hint">{{ t('Shared with “Anyone with the link”.', 'Partagée « Tous les utilisateurs disposant du lien ».') }}</p>
          </form>
          </div>
          <p class="hint border-t border-line px-4 py-3">
            {{ t('Required columns:', 'Colonnes obligatoires :') }} <strong class="font-semibold text-ink">{{ t('Name', 'Nom') }}</strong> {{ t('(or First name + Name)', '(ou Prénom + Nom)') }}, <strong class="font-semibold text-ink">Email</strong> {{ t('and', 'et') }} <strong class="font-semibold text-ink">{{ t('Department', 'Département') }}</strong>, {{ t('written as in the list of the {n} departments (the Excel template offers it as a drop-down).', 'écrit comme dans la liste des {n} départements (le modèle Excel la propose en liste déroulante).', { n: DEPARTMENTS.length }) }}
            {{ t('Template:', 'Modèle :') }} <a href="/modele-employes.xlsx" download class="link">Excel</a> {{ t('or', 'ou') }} <a href="/modele-employes.csv" download class="link">CSV</a>.
          </p>
        </div>

        <div v-else>
          <p class="px-4 pt-4">
            <strong class="fig font-semibold">{{ valid.length }}</strong> {{ t('row{s} ready to import', 'ligne{s} prête{s} à importer', { s: pl(valid.length) }) }}
            <span v-if="preview.length - valid.length" class="text-muted"> · {{ t('{n} skipped', '{n} ignorée{s}', { n: preview.length - valid.length, s: pl(preview.length - valid.length) }) }}</span>
          </p>
          <div class="mt-3 max-h-72 overflow-auto border-y border-line">
            <table class="table-x">
              <thead class="sticky top-0 z-10"><tr><th>{{ t('Name', 'Nom') }}</th><th>Email</th><th>{{ t('Department', 'Département') }}</th><th><span class="sr-only">{{ t('Status', 'État') }}</span></th></tr></thead>
              <tbody>
                <tr v-for="(r, i) in preview" :key="i" :class="r.issue ? 'text-muted' : ''">
                  <td class="font-semibold">{{ r.name || '—' }}</td><td>{{ r.email || '—' }}</td><td>{{ r.department ?? r.raw }}</td>
                  <td class="text-right">
                    <span v-if="r.issue" class="pill bg-bad-soft text-bad">{{ r.issue }}</span>
                    <Icon v-else name="check" :size="16" class="ml-auto text-ok" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="flex gap-2 p-4">
            <button type="button" class="btn-primary" :disabled="!valid.length || importing" @click="confirmImport">{{ t('Import {n}', 'Importer {n}', { n: valid.length }) }}</button>
            <button type="button" class="btn-ghost" @click="preview = null">{{ t('Cancel', 'Annuler') }}</button>
          </div>
        </div>
      </div>
    </section>

    <!-- list -->
    <section class="panel mt-4 overflow-hidden">
      <div class="panel-head">
        <h2 class="h-sec">{{ t('Staff list', 'Liste du personnel') }} <span class="fig ml-1 font-medium text-muted">{{ list.length }}</span></h2>
        <label class="relative w-full sm:max-w-xs">
          <span class="sr-only">{{ t('Search for an employee', 'Rechercher un employé') }}</span>
          <Icon name="search" :size="15" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input v-model="q" type="search" class="field pl-9" :placeholder="t('Name, email or department', 'Nom, email ou département')" />
        </label>
      </div>
      <!-- the department is required: point at the people who still need one -->
      <div v-if="!loading && (unplaced || toFix)" class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-bad-soft/60 px-4 py-2 text-body">
        <Icon name="alert" :size="15" class="shrink-0 text-bad" />
        <span class="min-w-0 flex-1">{{ unplaced
          ? t('{n} employee{s} without a department from the list. Edit them to choose one.', '{n} employé{s} sans département de la liste. Modifiez-les pour en choisir un.', { n: unplaced, s: pl(unplaced) })
          : t('Every employee now has a department from the list.', 'Tous les employés ont maintenant un département de la liste.') }}</span>
        <button type="button" class="link text-body font-semibold" @click="toFix = !toFix">{{ toFix ? t('Show everyone', 'Afficher tout le monde') : t('Show them', 'Les afficher') }}</button>
      </div>
      <StateError v-if="error" class="m-4" :message="error" @retry="reload" />
      <div v-else-if="loading" class="space-y-2 p-4" aria-busy="true"><div v-for="n in 5" :key="n" class="skel h-9" /></div>
      <div v-else class="overflow-x-auto">
        <table class="table-x">
          <thead><tr><th>{{ t('Name', 'Nom') }}</th><th class="hidden xl:table-cell">Email</th><th class="hidden sm:table-cell">{{ t('Department', 'Département') }}</th><th class="text-right">Points</th><th class="text-right"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            <template v-for="e in list" :key="e.id">
              <tr v-if="editId === e.id" class="bg-brand-soft/50">
                <td colspan="5" class="py-3">
                  <form class="grid gap-2 sm:grid-cols-[1fr_1.2fr_1fr_auto_auto] sm:items-end" @submit.prevent="saveEdit" @keydown.esc="editId = null">
                    <label class="lbl">{{ t('Name', 'Nom') }}<input v-model="draft.name" class="field mt-1 font-normal" autofocus /></label>
                    <label class="lbl">Email<input v-model="draft.email" type="email" class="field mt-1 font-normal" /></label>
                    <label class="lbl">{{ t('Department', 'Département') }}
                      <select v-model="draft.department" required class="field mt-1 font-normal" :class="!draft.department && 'text-muted'">
                        <option value="" disabled>{{ draftWas ? t('Choose (was “{d}”)', 'Choisir (avant : « {d} »)', { d: draftWas }) : t('Choose…', 'Choisir…') }}</option>
                        <option v-for="d in DEPARTMENTS" :key="d" :value="d" class="text-ink">{{ d }}</option>
                      </select>
                    </label>
                    <button class="btn-primary"><Icon name="check" :size="15" />{{ t('Save', 'Enregistrer') }}</button>
                    <button type="button" class="btn-ghost" @click="editId = null">{{ t('Cancel', 'Annuler') }}</button>
                  </form>
                </td>
              </tr>
              <tr v-else class="group hover:bg-subtle">
                <td class="w-full max-w-0 sm:w-auto sm:max-w-none">
                  <div class="flex min-w-0 items-center gap-2.5" :class="!e.active && 'opacity-60'">
                    <Avatar :name="e.name" size="sm" />
                    <div class="min-w-0 leading-tight">
                      <RouterLink :to="`/admin/employes/${e.id}`" class="font-semibold hover:text-brand hover:underline">{{ e.name }}</RouterLink>
                      <span v-if="!e.active" class="pill ml-2 bg-subtle text-muted ring-1 ring-line">{{ t('Cannot vote', 'Ne vote pas') }}</span>
                      <span class="block truncate text-meta text-muted xl:hidden">{{ e.email }}</span>
                      <span v-if="!isDepartment(e.department)" class="mt-0.5 inline-flex items-center gap-1 text-meta font-semibold text-bad sm:hidden"><Icon name="alert" :size="12" />{{ t('Department to choose', 'Département à choisir') }}</span>
                    </div>
                  </div>
                </td>
                <td class="hidden text-muted xl:table-cell">{{ e.email }}</td>
                <td class="hidden sm:table-cell">
                  <span v-if="isDepartment(e.department)" class="text-muted">{{ e.department }}</span>
                  <button v-else type="button" class="pill bg-bad-soft text-bad hover:underline" :title="t('Choose a department from the list', 'Choisir un département de la liste')" @click="startEdit(e)">
                    <Icon name="alert" :size="12" />{{ e.department ? t('“{d}”: not in the list', '« {d} » : hors liste', { d: e.department }) : t('No department', 'Sans département') }}
                  </button>
                </td>
                <td class="text-right">
                  <template v-if="avg.get(e.id)"><span class="fig font-semibold">{{ pts(avg.get(e.id)!.points) }}</span><span class="hidden text-meta text-muted sm:inline"> · {{ avg.get(e.id)!.votes }} vote{{ pl(avg.get(e.id)!.votes) }}</span></template>
                  <span v-else class="text-muted">—</span>
                </td>
                <td class="whitespace-nowrap text-right">
                  <div class="inline-flex items-center gap-0.5 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 has-[[aria-expanded=true]]:opacity-100 [@media(hover:hover)]:opacity-0">
                    <button type="button" class="btn-icon" :aria-label="t('Edit {n}', 'Modifier {n}', { n: e.name })" :title="t('Edit', 'Modifier')" @click="startEdit(e)"><Icon name="edit" :size="16" /></button>
                    <button type="button" class="btn-ghost h-8 px-2 text-meta" :aria-label="`${e.active ? t('Deactivate', 'Désactiver') : t('Reactivate', 'Réactiver')} ${e.name}`" @click="toggle(e.id, e.active)">
                      <Icon :name="e.active ? 'lock' : 'rotate'" :size="15" class="sm:hidden" /><span class="hidden sm:inline">{{ e.active ? t('Deactivate', 'Désactiver') : t('Reactivate', 'Réactiver') }}</span>
                    </button>
                    <ConfirmAction :title="t('Delete {n}?', 'Supprimer {n} ?', { n: e.name })"
                                   :text="t('The votes they gave and received are deleted too.', 'Ses votes donnés et reçus sont aussi supprimés.')"
                                   :confirm-label="t('Delete', 'Supprimer')" @confirm="del(e.id, e.name)">
                      <template #default="{ ask, open }">
                        <button type="button" class="btn-icon hover:bg-bad-soft hover:text-bad" :aria-expanded="open" :aria-label="t('Delete {n}', 'Supprimer {n}', { n: e.name })" :title="t('Delete', 'Supprimer')" @click="ask"><Icon name="trash" :size="16" /></button>
                      </template>
                    </ConfirmAction>
                  </div>
                </td>
              </tr>
            </template>
            <tr v-if="!list.length"><td colspan="5" class="py-10 text-center text-muted">{{ q || toFix ? t('No employee matches.', 'Aucun employé ne correspond.') : t('No employees yet. Add one or import a list.', 'Aucun employé. Ajoutez-en un ou importez une liste.') }}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
