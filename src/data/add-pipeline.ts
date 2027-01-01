// What Add pipeline offers: the repository's pipeline files, and a starter
// per platform that needs no signing, which builds from settings Oore keeps
// until the repository has a file. The starters of a Flutter app are here;
// the server proposes those of any other app it knows.
import type {
  BuildPlatform,
  CreatePipelineRequest,
  ProjectAppDetection,
  RepositoryConfigFile,
} from '@oore/client/models'

interface Starter {
  platform: BuildPlatform
  title: string
  /** Left out where the runner's own build command is the right one. */
  command?: string
  /** What runs before the build, besides what the runner adds. */
  prepare?: Array<string>
  files: Array<string>
}

const FLUTTER_STARTERS: ReadonlyArray<Starter> = [
  {
    platform: 'android',
    title: 'Android test app',
    command: 'flutter build apk --debug',
    files: ['build/app/outputs/flutter-apk/*.apk'],
  },
  // The runner builds it with --no-codesign, so it installs nowhere. An .ipa
  // needs the signing its workflow file names.
  {
    platform: 'ios',
    title: 'iOS app, unsigned',
    files: ['build/ios/iphoneos/*.app'],
  },
  {
    platform: 'macos',
    title: 'macOS app',
    files: ['build/macos/Build/Products/Release/*.app'],
  },
]

const TITLES = {
  android: 'Android test app',
  ios: 'iOS app',
  macos: 'macOS app',
} satisfies Record<BuildPlatform, string>

function starters(
  detection: ProjectAppDetection | null | undefined,
): ReadonlyArray<Starter> {
  if (!detection) return []
  if (detection.flutter)
    return FLUTTER_STARTERS.filter((starter) =>
      detection.platforms.includes(starter.platform),
    )
  return (detection.starters ?? []).map((starter) => ({
    platform: starter.platform,
    title: TITLES[starter.platform],
    command: starter.build,
    prepare: starter.prepare.map((command) => command.run),
    files: starter.artifacts,
  }))
}

/** One thing a pipeline can build from. */
export interface Offer {
  id: string
  title: string
  /** What the pipeline is called until someone types a name. */
  name: string
  /** The file's workflows, when a push can ask for more than one. */
  workflows: Array<string>
  runsNow: boolean
  /** Absent for a file. */
  starter?: Starter
}

/** Stands for a file whose path the person types. */
export const TYPED = 'typed'

/** The repository's valid files first, then the starters for its platforms. */
export function offers(
  files: ReadonlyArray<RepositoryConfigFile>,
  detection: ProjectAppDetection | null | undefined,
): Array<Offer> {
  const found = files
    .filter((file) => file.valid)
    .map((file) => ({
      id: `file:${file.path}`,
      title: file.path,
      name: file.suggested_name,
      workflows: file.workflows.length > 1 ? file.workflows : [],
      runsNow: false,
    }))
  const proposed = starters(detection).map((starter) => ({
    id: starter.platform,
    title: starter.title,
    name: starter.title,
    workflows: [],
    runsNow: true,
    starter,
  }))
  return [...found, ...proposed]
}

/** A file that is there but cannot build, with the first thing to fix. */
export function broken(
  files: ReadonlyArray<RepositoryConfigFile>,
): Array<{ path: string; error: string }> {
  return files
    .filter((file) => !file.valid)
    .map((file) => ({
      path: file.path,
      error: file.errors[0] ?? 'Oore cannot read this file',
    }))
}

export interface PipelineAsked {
  /** Absent when the person types the file's path. */
  offer: Offer | undefined
  path: string
  name: string
  workflow: string
}

/** What to send, or nothing while the name or the file is missing. */
export function pipelineRequest(
  asked: PipelineAsked,
): CreatePipelineRequest | undefined {
  const name = asked.name.trim()
  if (!name) return undefined
  const starter = asked.offer?.starter
  if (starter) {
    return {
      name,
      execution_config: {
        platforms: [starter.platform],
        commands: {
          pre_build: starter.prepare ?? [],
          build: [],
          post_build: [],
        },
        platform_commands: starter.command
          ? { [starter.platform]: starter.command }
          : {},
        artifact_patterns: starter.files,
      },
      concurrency: { cancel_previous: true },
    }
  }
  const path = asked.offer ? asked.offer.title : asked.path.trim()
  if (!path) return undefined
  return {
    name,
    config_path: path,
    workflow: asked.offer?.workflows.includes(asked.workflow)
      ? asked.workflow
      : undefined,
  }
}
