// What the demo's stores say about a submission before it is made.
import type { ReleaseStore, StoreReadinessItem } from '@oore/client/models'

const PLAY: Array<StoreReadinessItem> = [
  {
    code: 'content_rating',
    level: 'warn',
    store: 'google_play',
    title: 'The content rating is from an older questionnaire',
    detail: 'Google asks for a new one before 1 March',
    console_url: 'https://play.google.com/console',
  },
  {
    code: 'app_access',
    level: 'ok',
    store: 'google_play',
    title: 'The service account can publish',
  },
  {
    code: 'version_code',
    level: 'ok',
    store: 'google_play',
    title: 'The version code is higher than the one live',
  },
]

const APPLE: Array<StoreReadinessItem> = [
  {
    code: 'age_rating',
    level: 'block',
    store: 'app_store',
    title: 'The age rating needs an update',
    detail: 'Answer the new questions, then check again',
    console_url: 'https://appstoreconnect.apple.com',
  },
  {
    code: 'agreements',
    level: 'ok',
    store: 'app_store',
    title: 'Agreements are signed',
  },
  {
    code: 'screenshots',
    level: 'ok',
    store: 'app_store',
    title: 'Every screen size has screenshots',
  },
]

export const demoReadiness = (
  store: ReleaseStore,
): Array<StoreReadinessItem> => (store === 'app_store' ? APPLE : PLAY)
