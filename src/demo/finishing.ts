// A build that ends while somebody watches it: some 40 seconds after its page
// is first opened. Everything it says follows from the seconds since then.
import type { Build, BuildLogChunk } from '@oore/client/models'
import { demoState } from './state'
import { BUILD_IDS } from './seed'

/** It runs this long after it is first seen. */
export const FINISHES_AFTER = 40
/** How long it had been running by then. */
const RAN_BEFORE = 215
const FIRST_STEP = 34
// Together they last as long as the build: 62 + 40 × 3 = 13 modules × 14 tasks.
const LINES_BEFORE = 62
const LINES_A_SECOND = 3

const MODULES =
  'app camera_android cloud_firestore connectivity_plus file_picker firebase_auth firebase_core google_maps image_picker_android mobile_scanner path_provider_android shared_preferences_android url_launcher_android'.split(
    ' ',
  )
const TASKS =
  'preDebugBuild generateDebugResValues processDebugManifest packageDebugResources parseDebugLocalResources generateDebugRFile compileDebugKotlin compileDebugJavaWithJavac mergeDebugJniLibFolders mergeDebugNativeLibs stripDebugDebugSymbols mergeDebugJavaResource bundleDebugAar assembleDebug'.split(
    ' ',
  )
const TASK_LINES = MODULES.flatMap((module) =>
  TASKS.map((task) => `> Task :${module}:${task}`),
)

const marker = (event: 'start' | 'end', name: string) =>
  `[oore-step] ${JSON.stringify({
    event,
    name,
    ...(event === 'start' ? { command: name } : { status: 'succeeded' }),
  })}`

const GET = 'flutter pub get'
const BUILD = 'flutter build apk --debug'

function chunks(contents: ReadonlyArray<string>): Array<BuildLogChunk> {
  return contents.map((content, sequence) => ({
    sequence,
    content,
    stream: 'stdout',
  }))
}

/** Its log, `seconds` after it was first seen. */
export function finishingLog(seconds: number): Array<BuildLogChunk> {
  const written =
    LINES_BEFORE +
    Math.min(FINISHES_AFTER, Math.max(0, seconds)) * LINES_A_SECOND
  return chunks([
    marker('start', GET),
    `$ ${GET}`,
    'Resolving dependencies...',
    'Got dependencies!',
    marker('end', GET),
    marker('start', BUILD),
    `$ ${BUILD}`,
    "Running Gradle task 'assembleDebug'...",
    ...TASK_LINES.slice(0, written),
    ...(seconds < FINISHES_AFTER
      ? []
      : [
          '',
          'BUILD SUCCESSFUL in 3m 38s',
          "Running Gradle task 'assembleDebug'...                      218.4s",
          '✓ Built build/app/outputs/flutter-apk/app-debug.apk',
          marker('end', BUILD),
        ]),
  ])
}

/** What the daemon would answer about it by then. */
export function finishingAt(
  firstSeen: number,
  now: number,
): Pick<
  Build,
  'finished_at' | 'started_at' | 'status' | 'step_results' | 'updated_at'
> & { exit_code?: number } {
  const started = firstSeen - RAN_BEFORE
  const ends = firstSeen + FINISHES_AFTER
  const done = now >= ends
  const step = (name: string, from: number, to: number) => ({
    name,
    status: 'succeeded',
    exit_code: 0,
    started_at: from,
    finished_at: to,
    duration_ms: (to - from) * 1000,
  })
  const first = step(GET, started, started + FIRST_STEP)
  return done
    ? {
        status: 'succeeded',
        exit_code: 0,
        started_at: started,
        finished_at: ends,
        updated_at: ends,
        step_results: [first, step(BUILD, started + FIRST_STEP, ends)],
      }
    : {
        status: 'running',
        started_at: started,
        updated_at: now,
        step_results: [first],
      }
}

let firstSeen: number | undefined

/** Opening its page starts its last seconds; every later answer moves it on. */
export function moveFinishing(now: number, opened?: string): void {
  if (opened === BUILD_IDS.finishing) firstSeen ??= now
  const build = demoState.builds.find((each) => each.id === BUILD_IDS.finishing)
  // Somebody may have canceled it.
  if (firstSeen === undefined || build?.status !== 'running') return
  const next = finishingAt(firstSeen, now)
  Object.assign(build, next)
  demoState.buildLogs[build.id] = finishingLog(now - firstSeen)
  if (next.status !== 'succeeded') return
  demoState.artifacts[build.id] = [
    {
      id: 'art-finishing',
      build_id: build.id,
      name: 'app-debug.apk',
      artifact_type: 'apk',
      file_path: 'build/app/outputs/flutter-apk/app-debug.apk',
      file_size: 44_669_338,
      checksum: 'b1946ac92492',
      metadata: {
        buildType: 'debug',
        android_app: { version_name: '1.8.2', version_code: '91' },
      },
      state: 'available',
      created_at: now,
    },
  ]
}
