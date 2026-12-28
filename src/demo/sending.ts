// Sending a finished build to a store in the demo: the upload is a build of
// its own, and its release is there some seconds after somebody asks again.
import type {
  Artifact,
  Build,
  BuildDestination,
  BuildDestinationState,
  ReleaseStore,
  SendBuildRequest,
} from '@oore/client/models'
import type { DemoRelease } from './data/releases'
import { demoState } from './state'

const UPLOADS_FOR = 6
const FULL = 100
const STORES = [
  { store: 'google_play', step: 'publish-play' },
  { store: 'app_store', step: 'publish-app-store' },
] satisfies Array<{ store: ReleaseStore; step: string }>
const TO_STORE = ['app-store', 'app-store-connect']

const sent = new Map<string, { at: number; to: SendBuildRequest }>()

const signedForStore = ({ metadata }: Artifact) =>
  TO_STORE.some((method) => JSON.stringify(metadata).includes(`"${method}"`))

/** Whether the build made the file this store takes; nothing for no app. */
function fileFor(build: Build, store: ReleaseStore): boolean | undefined {
  const files = demoState.artifacts[build.id] ?? []
  if (store === 'google_play') {
    const own = files.filter((f) => ['aab', 'apk'].includes(f.artifact_type))
    return own.length === 0
      ? undefined
      : own.some((file) => file.artifact_type === 'aab')
  }
  const own = files.filter((file) => file.artifact_type === 'ipa')
  return own.length === 0 ? undefined : own.some(signedForStore)
}

/** One app has one name in both stores here. */
const appId = (build: Build) =>
  demoState.playConnections.get(build.project_id)?.package_name ??
  /"bundle_identifier":"([^"]+)"/.exec(
    JSON.stringify(demoState.artifacts[build.id] ?? []),
  )?.[1]

export function demoDestinations(build: Build): Array<BuildDestination> {
  const over = !['queued', 'running'].includes(build.status)
  if (!over || build.rehearsal || build.retry_steps) return []
  return STORES.flatMap(({ store, step }) => {
    const file = fileFor(build, store)
    if (file === undefined) return []
    const upload = demoState.builds.find(
      (other) =>
        other.source_build_id === build.id && other.retry_steps?.includes(step),
    )
    const released = demoState.releases.some(
      (release) => release.build_id === build.id && release.store === store,
    )
    const connected =
      store === 'google_play'
        ? demoState.playConnections.has(build.project_id)
        : demoState.appStoreConnections.has(build.project_id)
    const state = (): BuildDestinationState => {
      if (released || upload?.status === 'succeeded') return 'sent'
      if (upload && upload.status !== 'failed') return 'sending'
      if (!file) return 'no_file'
      return connected ? 'ready' : 'not_connected'
    }
    return [
      { store, state: state(), build_id: upload?.id, app_id: appId(build) },
    ]
  })
}

export const stepOf = (store: ReleaseStore): string =>
  store === 'google_play' ? 'publish-play' : 'publish-app-store'

export function startDemoUpload(
  upload: Build,
  to: SendBuildRequest,
  now: number,
): void {
  Object.assign(upload, { status: 'running', started_at: now })
  sent.set(upload.id, { at: now, to })
}

/** Uploads that had their time are over, and their release is there. */
export function moveUploads(now: number): void {
  for (const [id, { at, to }] of sent) {
    const upload = demoState.builds.find((build) => build.id === id)
    if (!upload || now < at + UPLOADS_FOR) continue
    sent.delete(id)
    Object.assign(upload, { status: 'succeeded', finished_at: now })
    demoState.releases.unshift(releaseOf(upload, to, now))
  }
}

function releaseOf(
  upload: Build,
  to: SendBuildRequest,
  now: number,
): DemoRelease {
  const play = to.store === 'google_play'
  const share = (to.rollout_percent ?? FULL) / FULL
  return {
    id: `rel-${upload.id}`,
    project_id: upload.project_id,
    build_id: upload.id,
    build_number: upload.build_number,
    store: to.store,
    platform: play ? 'android' : 'ios',
    track:
      play || to.track === 'app_store'
        ? to.track
        : (to.testflight_groups?.[0] ?? 'TestFlight'),
    version_name: upload.version_name ?? '1.0.0',
    version_code: upload.build_number,
    state: play ? (share < 1 ? 'rolling' : 'complete') : 'processing',
    rollout_fraction: play ? share : 0,
    health: 'unknown',
    policy: {
      steps: [1],
      interval_hours: 24,
      crash_rate_threshold: 0.02,
      approval: 'none',
    },
    awaiting_approval: false,
    created_at: now,
    updated_at: now,
  }
}
