import { createRouter, createWebHistory } from 'vue-router'
import { refreshSession, session } from './lib/api'

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', component: () => import('./views/vote/VoteFlow.vue') },
    { path: '/s/:id', component: () => import('./views/vote/VoteFlow.vue'), props: true },
    { path: '/admin/connexion', component: () => import('./views/admin/Login.vue') },
    { path: '/admin/mot-de-passe', component: () => import('./views/admin/SetPassword.vue') },
    {
      path: '/admin',
      component: () => import('./views/admin/AdminLayout.vue'),
      meta: { staff: true },
      children: [
        { path: '', component: () => import('./views/admin/Dashboard.vue') },
        { path: 'employes', component: () => import('./views/admin/Employees.vue') },
        { path: 'employes/:id', component: () => import('./views/admin/EmployeeDetail.vue'), props: true },
        { path: 'classement', component: () => import('./views/admin/Ranking.vue') },
        { path: 'sondages', component: () => import('./views/admin/SurveyList.vue') },
        { path: 'sondages/nouveau', component: () => import('./views/admin/SurveyWizard.vue') },
        { path: 'sondages/:id', component: () => import('./views/admin/SurveyDetail.vue'), props: true },
        { path: 'sondages/:id/modifier', component: () => import('./views/admin/SurveyWizard.vue'), props: true },
        // Admin IT only (cahier des charges, 7 Dec 2026)
        { path: 'votes', component: () => import('./views/admin/Votes.vue'), meta: { it: true } },
        { path: 'acces', component: () => import('./views/admin/Access.vue'), meta: { it: true } },
        { path: 'journal', component: () => import('./views/admin/Journal.vue'), meta: { it: true } },
        // settings sub-tab, for everyone; IT-only sections are guarded in the page
        { path: 'parametres', redirect: '/admin/parametres/profil' },
        { path: 'parametres/:section', component: () => import('./views/admin/Settings.vue'), props: true },
      ],
    },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async to => {
  if (!to.matched.some(r => r.meta.staff)) return true
  if (!session.ready) await refreshSession()
  if (!session.role) return { path: '/admin/connexion', query: { r: to.fullPath } }
  if (to.matched.some(r => r.meta.it) && session.role !== 'it') return '/admin'
  return true
})
