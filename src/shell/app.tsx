import { createRouter, intentPreload } from '@solidjs/router'
import { QueryClientProvider } from '@tanstack/solid-query'
import { lazy, type Component } from 'solid-js'
import { cache } from '../data/cache'
import { OverlayRoot } from '../kit/overlays'
import { Shell } from './shell'

/**
 * A page whose code does not come says so in its own place. Left to fail, it
 * would hold the page before it, and every click on it, for good.
 */
const page = (load: () => Promise<{ default: Component }>) =>
  lazy(() =>
    load().catch((cause: unknown) => ({
      default: () => {
        throw cause
      },
    })),
  )

const Setup = page(() => import('../screens/setup'))

const Router = createRouter({
  preloadLinks: intentPreload(),
  routes: [
    { path: '/', component: page(() => import('../screens/home')) },
    { path: '/apps', component: page(() => import('../screens/apps')) },
    {
      path: '/apps/:projectId',
      component: page(() => import('../screens/app')),
    },
    {
      path: '/apps/:projectId/credentials/:credentialId',
      component: page(() => import('../screens/credential')),
    },
    {
      path: '/apps/:projectId/pipelines/:pipelineId',
      component: page(() => import('../screens/pipeline')),
    },
    {
      path: '/apps/:projectId/crashes/:store/:crashId',
      component: page(() => import('../screens/crash')),
    },
    { path: '/builds', component: page(() => import('../screens/builds')) },
    {
      path: '/builds/:buildId',
      component: page(() => import('../screens/build')),
    },
    {
      path: '/settings/runners',
      component: page(() => import('../screens/runners')),
    },
    {
      path: '/settings/runners/new',
      component: page(() => import('../screens/add-runner')),
    },
    {
      path: '/settings/runners/:runnerId',
      component: page(() => import('../screens/runner')),
    },
    {
      path: '/settings/artifacts',
      component: page(() => import('../screens/storage')),
    },
    {
      path: '/settings/api-tokens',
      component: page(() => import('../screens/api-tokens')),
    },
    {
      path: '/settings/secrets',
      component: page(() => import('../screens/store-keys')),
    },
    {
      path: '/settings/secrets/:credentialId',
      component: page(() => import('../screens/credential')),
    },
    {
      path: '/settings/store-accounts',
      component: page(() => import('../screens/store-accounts')),
    },
    {
      path: '/settings/store-accounts/:credentialId',
      component: page(() => import('../screens/credential')),
    },
    {
      path: '/testers',
      component: page(() => import('../screens/testers')),
    },
    {
      path: '/settings/notifications',
      component: page(() => import('../screens/channels')),
    },
    {
      path: '/settings/notifications/:channelId',
      component: page(() => import('../screens/channel')),
    },
    {
      path: '/settings/sources',
      component: page(() => import('../screens/sources')),
    },
    {
      path: '/settings/sources/:integrationId',
      component: page(() => import('../screens/source')),
    },
    {
      path: '/settings/general',
      component: page(() => import('../screens/general')),
    },
    {
      path: '/settings/agents',
      component: page(() => import('../screens/agents')),
    },
    {
      path: '/settings/audit-log',
      component: page(() => import('../screens/audit-log')),
    },
    {
      path: '/settings/updates',
      component: page(() => import('../screens/updates')),
    },
    {
      path: '/settings/users',
      component: page(() => import('../screens/users')),
    },
    {
      path: '/settings/users/:userId',
      component: page(() => import('../screens/user')),
    },
    {
      path: '/health',
      component: page(() => import('../screens/health')),
    },
    {
      path: '/approvals',
      component: page(() => import('../screens/approvals')),
    },
    {
      path: '/approvals/:approvalId',
      component: page(() => import('../screens/approval')),
    },
    {
      path: '/releases',
      component: page(() => import('../screens/releases')),
    },
    {
      path: '/releases/:releaseId',
      component: page(() => import('../screens/release')),
    },
    { path: '/wall', component: page(() => import('../screens/wall')) },
    {
      path: '/account/notifications',
      component: page(() => import('../screens/my-notifications')),
    },
    {
      path: '/account/preferences',
      component: page(() => import('../screens/preferences')),
    },
    { path: '/device', component: page(() => import('../screens/device')) },
    { path: '/connect', component: page(() => import('../screens/connect')) },
    { path: '/login', component: page(() => import('../screens/sign-in')) },
    {
      path: '/auth/callback',
      component: page(() => import('../screens/signed-in')),
    },
    // The React app had a page per setup step; those addresses still open.
    { path: '/setup', component: Setup },
    { path: '/setup/*step', component: Setup },
    // The kit gallery is a reference for people building screens.
    ...(import.meta.env.DEV
      ? [{ path: '/kit', component: page(() => import('../screens/kit')) }]
      : []),
    { path: '*rest', component: page(() => import('../screens/not-found')) },
  ],
})

export function App() {
  return (
    <QueryClientProvider client={cache}>
      <Router>
        {(props) => (
          <OverlayRoot>
            <Shell>{props.children}</Shell>
          </OverlayRoot>
        )}
      </Router>
    </QueryClientProvider>
  )
}
