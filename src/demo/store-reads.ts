// When the demo reads its stores, and what they refuse. A read takes a
// moment here too, so people see one start and end.
import type { StoreProblem, StoreReadStatus } from '@oore/client/models'

const READ_MS = 2600
const MS = 1000

export const DEMO_PLAY_EMAIL =
  'oore-publisher@oore-demo.iam.gserviceaccount.com'

export const DEMO_NO_ACCESS: StoreProblem = {
  code: 'no_access',
  message: 'This account has no access to the app in Google Play',
  detail:
    'Google Play refused to read the crash rate (403 Forbidden): The caller does not have permission',
  account: DEMO_PLAY_EMAIL,
  fix_url: 'https://play.google.com/console/developers/users-and-permissions',
}

export const DEMO_NO_ROLE: StoreProblem = {
  code: 'no_access',
  message:
    'This account needs the Firebase Crashlytics Viewer role in this Firebase project',
  detail: 'Google refused (403 Forbidden): The caller does not have permission',
  account: DEMO_PLAY_EMAIL,
  fix_url:
    'https://console.cloud.google.com/iam-admin/iam?project=530912874466',
}

/** By app: when the read that was asked for is over. */
const reads = new Map<string, number>()

export const startDemoRead = (projectId: string): void => {
  reads.set(projectId, Date.now() + READ_MS)
}

export function demoStatus(
  projectId: string,
  checkedAt: number | null | undefined,
  problem: StoreProblem | undefined,
): StoreReadStatus {
  const over = reads.get(projectId)
  if (over !== undefined && over > Date.now()) {
    return { reading: true, checked_at: checkedAt }
  }
  return {
    reading: false,
    checked_at: over === undefined ? checkedAt : Math.floor(over / MS),
    problem,
  }
}
