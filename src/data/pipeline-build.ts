// What a pipeline builds from its own settings, and changing it: the
// commands, the files each build keeps, and where it runs.
import type {
  Pipeline,
  PipelineEnvVar,
  UpdatePipelineRequest,
} from '@oore/client/models'

/** The platforms whose build command a pipeline can replace. */
const COMMANDED = ['android', 'ios', 'macos'] as const
type Commanded = (typeof COMMANDED)[number]

export interface BuildEdit {
  /** As typed, for each platform the pipeline builds. Empty is Oore's own. */
  commands: Array<{ platform: Commanded; command: string }>
  /** As typed: patterns separated by commas. */
  files: string
  /** Empty follows the repository. */
  flutter: string
  /** Commands before, for and after the build, one a line. */
  before: string
  /** Replaces the command of every platform, unless it is empty. */
  build: string
  after: string
  /** NAME=value, one a line. */
  variables: string
  /** Labels a runner needs, separated by commas. Empty is any Mac. */
  labels: string
  /** Added to the build number the stores get. */
  offset: number
  vm: boolean
}

const linesOf = (typed: string): Array<string> =>
  typed
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

export function buildEditOf(pipeline: Pipeline): BuildEdit {
  const settings = pipeline.execution_config
  return {
    commands: COMMANDED.filter((platform) =>
      settings.platforms.includes(platform),
    ).map((platform) => ({
      platform,
      command: settings.platform_commands?.[platform] ?? '',
    })),
    files: settings.artifact_patterns.join(', '),
    flutter: settings.flutter_version ?? '',
    before: settings.commands.pre_build.join('\n'),
    build: settings.commands.build.join('\n'),
    after: settings.commands.post_build.join('\n'),
    variables: (settings.env ?? [])
      .map(({ key, value }) => `${key}=${value}`)
      .join('\n'),
    labels: (settings.runs_on ?? []).join(', '),
    offset: settings.build_number_offset ?? 0,
    vm: settings.isolation === 'vm',
  }
}

const VARIABLE = /^([A-Za-z_]\w*)\s*=(.*)$/

/** The variables as typed, or nothing when a line has no name. */
function variablesOf(typed: string): Array<PipelineEnvVar> | undefined {
  const found = linesOf(typed).map((line) => VARIABLE.exec(line))
  return found.some((line) => line === null)
    ? undefined
    : found.map((line) => ({
        key: line?.[1] ?? '',
        value: line?.[2]?.trim() ?? '',
      }))
}

export function buildError(
  pipeline: Pipeline,
  edit: BuildEdit,
): [key: keyof BuildEdit, says: string] | undefined {
  return edit.variables === buildEditOf(pipeline).variables ||
    variablesOf(edit.variables)
    ? undefined
    : ['variables', 'Write each as NAME=value']
}

/** Patterns as typed. A comma inside braces belongs to its pattern. */
export function patterns(typed: string): Array<string> {
  const found: Array<string> = []
  let depth = 0
  let now = ''
  for (const letter of typed) {
    if (letter === '{') depth += 1
    if (letter === '}') depth = Math.max(0, depth - 1)
    if (letter === ',' && depth === 0) {
      found.push(now)
      now = ''
    } else {
      now += letter
    }
  }
  return [...found, now].map((each) => each.trim()).filter(Boolean)
}

/** What to send for an edit. The rest of the build settings are kept. */
export function buildChanges(
  pipeline: Pipeline,
  edit: BuildEdit,
): UpdatePipelineRequest {
  const settings = pipeline.execution_config
  // A stored command or value can hold more than one line, so what was not
  // changed is sent as it is stored.
  const was = buildEditOf(pipeline)
  const stage = (before: string, now: string, stored: Array<string>) =>
    now === before ? stored : linesOf(now)
  const commands = { ...settings.platform_commands }
  for (const { platform, command } of edit.commands) {
    commands[platform] = command.trim() || undefined
  }
  return {
    execution_config: {
      ...settings,
      platform_commands: commands,
      artifact_patterns: patterns(edit.files),
      flutter_version: edit.flutter.trim() || null,
      commands: {
        pre_build: stage(was.before, edit.before, settings.commands.pre_build),
        build: stage(was.build, edit.build, settings.commands.build),
        post_build: stage(was.after, edit.after, settings.commands.post_build),
      },
      env:
        edit.variables === was.variables
          ? settings.env
          : variablesOf(edit.variables),
      runs_on: patterns(edit.labels.toLowerCase()),
      build_number_offset: edit.offset,
      isolation: edit.vm ? 'vm' : 'host',
    },
  }
}
