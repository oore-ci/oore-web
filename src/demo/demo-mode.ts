import { isLoopback } from '../data/opening'

const READ_ONLY_REASON = 'Action not allowed on demo.'

export const isDemoMode = import.meta.env.VITE_DEMO_MODE === 'true'

export function isLocalDemoHost(hostname: string): boolean {
  return hostname === '0.0.0.0' || isLoopback(hostname)
}

export function isDemoMutationAllowed(
  method: string,
  path: string,
  hostname = globalThis.window?.location.hostname ?? '',
): boolean {
  if (method === 'GET' || method === 'HEAD') return true
  if (isLocalDemoHost(hostname)) return true
  return (
    path.startsWith('/v1/auth/') ||
    // Personal choices: pins and notification settings change nothing shared.
    path.endsWith('/favorite') ||
    path === '/v1/users/me/notification-preferences' ||
    path.startsWith('/v1/device-registrations') ||
    path.endsWith('/device-registrations') ||
    path === '/v1/artifacts/query' ||
    // Dry runs: they plan or generate, and store nothing.
    path === '/v1/pipelines/plan' ||
    path === '/v1/pipelines/export-yaml' ||
    path === '/v1/pipelines/import-yaml' ||
    path.includes('/validate') ||
    path.endsWith('/download-link') ||
    path.endsWith('/install-link')
  )
}

export function isDemoMutationBlocked(method: string, path: string): boolean {
  return isDemoMode && !isDemoMutationAllowed(method, path)
}

export { READ_ONLY_REASON }
