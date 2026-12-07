// The console's map: sidebar, quick search and the settings panel all read it.
import { ref } from 'vue'
import { t } from './i18n'
import type { Role } from './types'

export interface NavItem { to: string; label: string; icon: string; exact?: boolean }

/** what HR and IT both use, every day */
export const mainNav = (): NavItem[] => [
  { to: '/admin', label: t('Home', 'Accueil'), icon: 'home', exact: true },
  { to: '/admin/classement', label: t('Ranking', 'Classement'), icon: 'trophy' },
  { to: '/admin/sondages', label: t('Surveys', 'Sondages'), icon: 'clipboard' },
  { to: '/admin/employes', label: t('Employees', 'Employés'), icon: 'users' },
]

/** IT admin only */
export const adminNav = (): NavItem[] => [
  { to: '/admin/votes', label: 'Votes', icon: 'vote' },
  { to: '/admin/acces', label: t('Access', 'Accès'), icon: 'key' },
  { to: '/admin/journal', label: t('Activity log', 'Journal'), icon: 'list' },
]

export const navFor = (role: Role | null) => [...mainNav(), ...(role === 'it' ? adminNav() : [])]

export interface SettingsSection { id: string; label: string; icon: string; it?: boolean; keywords: string }

export const settingsSections = (role: Role | null): SettingsSection[] => [
  { id: 'profil', label: t('Profile', 'Profil'), icon: 'user', keywords: 'profile profil name nom prenom first last email password mot de passe' },
  { id: 'langue', label: t('Language', 'Langue'), icon: 'globe', keywords: 'language langue english anglais francais french' },
  { id: 'guide', label: t('Getting started', 'Guide de prise en main'), icon: 'book', keywords: 'guide help aide start debut prise en main survey sondage import' },
  { id: 'documentation', label: t('Technical documentation', 'Documentation technique'), icon: 'code', it: true, keywords: 'technical technique documentation firebase firestore vercel database base backup sauvegarde export rules regles' },
  { id: 'support', label: t('Support documents', 'Documents de support'), icon: 'lifebuoy', it: true, keywords: 'support documents template modele excel csv download telecharger links liens' },
].filter(s => !s.it || role === 'it')

/** last page visited outside the settings, where « < Settings » goes back to */
export const lastConsolePage = ref('/admin')
