// A release in words: where it stands in the store, what happens next, and
// who has to do something about it. What each action does is in
// `release-decisions.ts`.
import type {
  Release,
  ReleaseHistoryEntry,
  ReleaseState,
} from '@oore/client/models'
import type { App, StateName, Stop } from '../kit'
import { testflightEnds } from './testflight-expiry'
import { HOUR, ago, span } from './time'
