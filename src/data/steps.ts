// A build's log is one stream of lines. The runner marks where each step
// starts and ends, and the build keeps each finished step's time. This file
// turns the two into the steps and lines the build page shows.
import type {
  BuildFailureHint,
  BuildLogChunk,
  StepResult,
} from '@oore/client/models'
import * as v from 'valibot'
import type { LogLine, StateName, Step } from '../kit'
import type { UsualStep } from './pace'

/** Names for the build steps that can be retried on their own. */
const RETRY_LABELS = new Map([
  ['publish-play', 'Google Play upload'],
  ['publish-app-store', 'App Store upload'],
])

export function retryLabel(step: string): string {
  return RETRY_LABELS.get(step) ?? step
}

const STORES = new Map([
  ['publish-play', 'Google Play'],
  ['publish-app-store', 'App Store Connect'],
])

export interface ReleaseTo {
  step: string
  /** The stores this sends to: its own, and every one after it. */
  to: string
}

/**
 * The ways to release what a rehearsal checked. Oore runs the upload asked
 * for and the ones after it, so the first sends to every store.
 */
export function releasesOf(steps: ReadonlyArray<string>): Array<ReleaseTo> {
  return steps.map((step, index) => ({
    step,
    to: steps
      .slice(index)
      .map((each) => STORES.get(each) ?? each)
      .join(' and '),
  }))
}

/** Labels for the steps the runner adds around a pipeline's own steps. */
const RUNNER_LABELS = new Map([
  ['checkout', 'Check out code'],
  ['vm-start', 'Start VM'],
  ['flutter-version', 'Set up Flutter'],
  ['android-sign', 'Verify Android signing'],
  ['ios-sign', 'Sign iOS app'],
  ['analyze', 'Analyze code'],
  ['artifacts', 'Collect artifacts'],
  ['publish-play', 'Upload to Google Play'],
  ['publish-app-store', 'Upload to App Store Connect'],
  ['rehearse-play', 'Rehearse Google Play release'],
  ['rehearse-app-store', 'Rehearse App Store submission'],
])

const STAGE_LABELS = new Map([
  ['pre_build', 'Pre-build'],
  ['build', 'Build'],
  ['post_build', 'Post-build'],
])

/** The name a v1 pipeline gives its unnamed commands, such as `pre_build-1`. */
const NUMBERED = /^(pre_build|build|post_build)-(\d+)$/

/**
 * What a step is called on screen. Runner steps and the numbered commands of
 * a v1 pipeline get readable names; a step the pipeline file names keeps its
 * own. `names` lists the build's steps, so a stage's command is only numbered
 * when the stage has more than one.
 */
export function stepTitle(name: string, names: Iterable<string> = []): string {
  const runner = RUNNER_LABELS.get(name)
  if (runner) return runner
  const numbered = NUMBERED.exec(name)
  if (!numbered) return name
  const [, stage = '', index = ''] = numbered
  const label = STAGE_LABELS.get(stage) ?? stage
  const hasSibling = [...names].some(
    (other) => other !== name && NUMBERED.exec(other)?.[1] === stage,
  )
  return hasSibling || index !== '1' ? `${label} ${index}` : label
}

export function stepState(status: string): StateName {
  switch (status) {
    case 'succeeded':
      return 'ok'
    case 'running':
      return 'run'
    case 'failed':
    case 'timed_out':
      return 'bad'
    case 'skipped':
    case 'canceled':
      return 'skip'
    default:
      return 'wait'
  }
}

export const MARKER = '[oore-step] '

const markerSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.object({
    event: v.picklist(['start', 'end']),
    name: v.pipe(v.string(), v.trim(), v.minLength(1)),
    status: v.optional(v.string()),
    command: v.optional(v.string()),
  }),
)

function readMarker(content: string) {
  if (!content.startsWith(MARKER)) return undefined
  const marker = v.safeParse(markerSchema, content.slice(MARKER.length))
  // A line that only looks like a marker is ordinary output.
  return marker.success ? marker.output : undefined
}

/** The step that this line starts. */
export function startedStep(content: string): string | undefined {
  const marker = readMarker(content)
  return marker?.event === 'start' ? marker.name : undefined
}

export const isMarker = (content: string): boolean =>
  readMarker(content) !== undefined

export interface StepLog {
  name: string
  title: string
  status: string
  command: string | undefined
  /** Absent while the step runs, and for a step that left no result. */
  result: StepResult | undefined
  lines: Array<BuildLogChunk>
}

export interface ReadLog {
  /** The build's steps in the order they ran, each with its own lines. */
  steps: Array<StepLog>
  /**
   * Lines no step claims. A log without markers is all loose lines; a
   * marked one has a few, written between steps.
   */
  loose: Array<BuildLogChunk>
}

export function readLog(
  chunks: ReadonlyArray<BuildLogChunk>,
  results: ReadonlyArray<StepResult>,
): ReadLog {
  const steps = new Map<string, StepLog>()
  const step = (name: string): StepLog => {
    const known = steps.get(name)
    if (known) return known
    const added: StepLog = {
      name,
      title: name,
      status: 'pending',
      command: undefined,
      result: undefined,
      lines: [],
    }
    steps.set(name, added)
    return added
  }

  const loose: Array<BuildLogChunk> = []
  let open: string | undefined
  for (const chunk of chunks) {
    const marker = readMarker(chunk.content)
    if (!marker) {
      if (open) step(open).lines.push(chunk)
      else loose.push(chunk)
      continue
    }
    const marked = step(marker.name)
    if (marker.event === 'start') {
      marked.status = 'running'
      marked.command = marker.command?.trim() || marked.command
      open = marker.name
    } else {
      marked.status = marker.status?.trim() || 'succeeded'
      if (open === marker.name) open = undefined
    }
  }
  for (const result of results) {
    const finished = step(result.name)
    finished.status = result.status
    finished.result = result
  }

  // Finished steps go by their recorded start. A step without a result is
  // running or never reported, and comes after them in the order it logged.
  const found = [...steps.values()]
  const order = new Map(found.map((each, index) => [each.name, index]))
  const rank = (each: StepLog) =>
    each.result ? each.result.started_at : Number.POSITIVE_INFINITY
  found.sort(
    (a, b) =>
      rank(a) - rank(b) || (order.get(a.name) ?? 0) - (order.get(b.name) ?? 0),
  )
  for (const each of found) each.title = stepTitle(each.name, steps.keys())
  return { steps: found, loose }
}

/** Loose lines as one log, for a build whose log names no steps. */
export function looseLog(lines: Array<BuildLogChunk>, status: string): StepLog {
  return {
    name: '',
    title: 'Log',
    status,
    command: undefined,
    result: undefined,
    lines,
  }
}

const SECOND = 1000

/**
 * The steps on the build's time axis. A step without a recorded time starts
 * where the one before it ended; one that is running lasts until now. The
 * steps in `usual` that have not begun follow, for as long as they usually
 * take.
 */
export function timeline(
  steps: ReadonlyArray<StepLog>,
  startedAt: number | undefined,
  nowSeconds: number,
  usual: ReadonlyArray<UsualStep> = [],
  /** Steps that have not run yet follow the one that runs. */
  going = true,
): Array<Step> {
  const origin =
    startedAt ??
    steps.find((step) => step.result)?.result?.started_at ??
    nowSeconds
  let end = 0
  const begun = steps.map((step) => {
    const start = step.result
      ? Math.max(0, (step.result.started_at - origin) * SECOND)
      : end
    const duration = step.result
      ? Math.max(0, step.result.duration_ms)
      : step.status === 'running'
        ? Math.max(0, (nowSeconds - origin) * SECOND - start)
        : 0
    end = Math.max(end, start + duration)
    const usually = usual.find((each) => each.name === step.name)?.duration
    return {
      id: step.name,
      title: step.title,
      state: stepState(step.status),
      start,
      duration,
      usual: usually,
    }
  })
  // The one that runs has its usual length ahead of it, or is over it.
  const running = steps.findIndex((step) => step.status === 'running')
  const now = usual.find((step) => step.name === steps[running]?.name)
  if (now) end = Math.max(end, begun[running].start + now.duration)
  const names = usual.map((step) => step.name)
  const ahead = (going ? usual : [])
    .filter((step) => !steps.some((each) => each.name === step.name))
    .map((step): Step => {
      const start = end
      end += step.duration
      return {
        id: step.name,
        title: stepTitle(step.name, names),
        state: 'wait',
        start,
        duration: step.duration,
      }
    })
  return [...begun, ...ahead]
}

export function lastFailed(steps: ReadonlyArray<StepLog>): StepLog | undefined {
  return steps.findLast(failed)
}

/**
 * The step whose log says why a build stopped: the one it failed at, or the
 * last one that wrote anything when that one wrote nothing.
 */
export function leadStep(steps: ReadonlyArray<StepLog>): StepLog | undefined {
  return (
    steps.findLast((step) => failed(step) && step.lines.length > 0) ??
    steps.findLast((step) => step.lines.length > 0)
  )
}

/** What is left to say of a step that stopped without a word. */
export function silentCause(steps: ReadonlyArray<StepLog>): string | undefined {
  const at = lastFailed(steps)
  if (!at || at.lines.length > 0) return undefined
  const how = at.status === 'timed_out' ? 'ran out of time' : 'stopped'
  const code = at.result?.exit_code
  return code
    ? `${at.title} ${how} with exit code ${code} and wrote nothing`
    : `${at.title} ${how} and wrote nothing`
}

// oxlint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g
// oxlint-disable-next-line no-control-regex
const ANSI_RED = /\u001b\[(?:\d+;)*(?:31|91)(?:;\d+)*m/
// oxlint-disable-next-line no-control-regex
const ANSI_DIM = /\u001b\[(?:\d+;)*(?:2|90)(?:;\d+)*m/
const OORE_PREFIX = /^\[oore-[a-z-]+\]\s*/

const ERROR_PATTERNS = [
  // The Kotlin compiler's error lines.
  /^e: /,
  /^(?:error|fatal|failure|exception|panic)(?:\b|:)/i,
  /(?:^|\s)(?:error|fatal|exception|panic):\s/i,
  /\b(?:build failed|failed with|execution failed|uncaught exception)\b/i,
  // A store that turned an upload down.
  /^\[oore-publish\] .*\b(?:refused|rejected|failed)\b/i,
]

/** Lines that say that it failed, not why: the line before says more. */
const EMPTY_ERRORS = [
  /^failure: build failed with an exception/i,
  /^build failed\b/i,
  /^execution failed for task/i,
  /^encountered error while/i,
]

/** A test that failed, as `flutter test` and `dart test` name it. */
const FAILED_TEST = /^\d+:\d\d .*\[E\]$/

/** An error whose next, indented lines belong to it. */
const OPENS_BLOCK = [FAILED_TEST, /\.dart:\d+:\d+: Error: /]

/** Does this line read as an error, by what tools usually print? */
export function isErrorLine(text: string): boolean {
  const line = text.trim()
  if (!line || line.startsWith('$ ')) return false
  return (
    FAILED_TEST.test(line) ||
    ERROR_PATTERNS.some((pattern) => pattern.test(line))
  )
}

const saysLittle = (text: string): boolean =>
  EMPTY_ERRORS.some((empty) => empty.test(text.trim()))

function failed(step: StepLog): boolean {
  return step.status === 'failed' || step.status === 'timed_out'
}

/**
 * A line as a terminal leaves it: without colour codes, and with only the
 * last of the texts that a progress bar wrote over each other.
 */
function shownText(chunk: BuildLogChunk): string {
  const text = chunk.content.replace(ANSI, '').replace(/\r+$/, '')
  return text.slice(text.lastIndexOf('\r') + 1)
}

/** Which lines of a failed step say what went wrong. */
function errorLines(
  chunks: ReadonlyArray<BuildLogChunk>,
  texts: ReadonlyArray<string>,
): Array<boolean> {
  let block = false
  const marks = texts.map((text, index) => {
    const inside: boolean = block && /^\s+\S/.test(text)
    const error = isErrorLine(text) || ANSI_RED.test(chunks[index].content)
    block = inside || OPENS_BLOCK.some((opens) => opens.test(text.trim()))
    return inside || error
  })
  // "Build failed" points nowhere when another line says why.
  const better = marks.some((mark, index) => mark && !saysLittle(texts[index]))
  return better
    ? marks.map((mark, index) => mark && !saysLittle(texts[index]))
    : marks
}

// The page reads a step's lines many times for each time they change.
const readOnce = new WeakMap<StepLog, Array<LogLine>>()

/**
 * A step's lines as the Log shows them. Colour codes are dropped: a log is
 * ink on the page, and red is kept for the errors of a step that failed.
 */
export function logLines(step: StepLog): Array<LogLine> {
  const known = readOnce.get(step)
  if (known) return known
  const texts = step.lines.map(shownText)
  const errors = failed(step) ? errorLines(step.lines, texts) : undefined
  const lines = texts.map((text, index) => {
    const line: LogLine = { n: index + 1, text }
    if (text.startsWith('$ ')) line.kind = 'cmd'
    else if (errors?.[index]) line.kind = 'err'
    else if (
      OORE_PREFIX.test(text) ||
      ANSI_DIM.test(step.lines[index].content)
    ) {
      line.kind = 'dim'
    }
    return line
  })
  readOnce.set(step, lines)
  return lines
}

/** A line of a build's log: whose log it is in, and which one it is. */
export interface LogSpot {
  /** The step's name, or nothing for a log that names no steps. */
  step: string
  /** Counted from 1. */
  line: number
}

export interface Explaining extends LogSpot {
  text: string
}

/**
 * The line that best explains a failed step: where its last errors begin,
 * else its last line that says anything.
 */
function explaining(step: StepLog): Explaining | undefined {
  if (!failed(step)) return undefined
  const texts = step.lines.map(shownText)
  // A device step ends with the runner removing its simulator or emulator,
  // which never explains the failure.
  const says = (text: string) =>
    text.trim() !== '' && !text.startsWith('[oore-device]')
  const good = (text: string) => isErrorLine(text) && !saysLittle(text)
  let at = texts.findLastIndex(good)
  // One error in several lines is read from its first.
  while (at > 0 && good(texts[at - 1])) at -= 1
  if (at === -1) at = texts.findLastIndex(isErrorLine)
  if (at === -1) at = texts.findLastIndex(says)
  if (at === -1) at = texts.findLastIndex((text) => text.trim() !== '')
  return at === -1
    ? undefined
    : {
        step: step.name,
        line: at + 1,
        text: texts[at].replace(OORE_PREFIX, '').trim(),
      }
}

export function failureLine(step: StepLog): string | undefined {
  return explaining(step)?.text
}

/** Where a line the daemon quotes is, by its number and then by its words. */
function quoted(
  steps: ReadonlyArray<StepLog>,
  hint: Pick<BuildFailureHint, 'line' | 'sequence'>,
): Explaining | undefined {
  // The daemon cuts a long line and ends it with dots.
  const words = hint.line.replace(/…$/, '').trim()
  if (!words) return undefined
  const same = (chunk: BuildLogChunk) => shownText(chunk).includes(words)
  for (const exact of [true, false]) {
    for (const step of steps) {
      const at = step.lines.findIndex(
        (chunk) => same(chunk) && (!exact || chunk.sequence === hint.sequence),
      )
      if (at !== -1) {
        return { step: step.name, line: at + 1, text: hint.line }
      }
    }
  }
  return undefined
}

/**
 * The line of the log that says why the build stopped: the one the daemon
 * found, unless it only says that it failed and the log has a better one.
 */
export function leadLine(
  steps: ReadonlyArray<StepLog>,
  hint: Pick<BuildFailureHint, 'line' | 'sequence'> | null | undefined,
): Explaining | undefined {
  const lead = leadStep(steps)
  const own = lead && explaining(lead)
  const told = hint ? quoted(steps, hint) : undefined
  if (!told) return own
  return saysLittle(told.text) && own && !saysLittle(own.text) ? own : told
}

/** Where the log says that this test failed, in its own step or elsewhere. */
export function testLine(
  steps: ReadonlyArray<StepLog>,
  test: { name: string; step: string },
): LogSpot | undefined {
  const own = steps.filter((step) => step.name === test.step)
  const names = (text: string) => text.includes(test.name)
  for (const step of [...own, ...steps]) {
    const lines = logLines(step)
    const line =
      lines.find((each) => FAILED_TEST.test(each.text) && names(each.text)) ??
      lines.find((each) => each.kind === 'err' && names(each.text))
    if (line) return { step: step.name, line: line.n }
  }
  return undefined
}

/**
 * Whether the lines of the step a build stopped at tell as much as its whole
 * log: all that points into the log points into them.
 */
export function leadIsEnough(
  steps: ReadonlyArray<StepLog>,
  points: {
    hint: Pick<BuildFailureHint, 'line' | 'sequence'> | null | undefined
    test: { name: string; step: string } | undefined
    /** An explanation quotes lines from anywhere. */
    quotes: boolean
  },
): boolean {
  const { hint, test, quotes } = points
  const own = lastFailed(steps)?.lines ?? []
  return (
    own.length > 0 &&
    !quotes &&
    (!hint || own.some((chunk) => chunk.sequence === hint.sequence)) &&
    (!test || testLine(steps, test)?.step === test.step)
  )
}

/** Where the log holds a line somebody quotes, the last time it was written. */
export function quotedLine(
  steps: ReadonlyArray<StepLog>,
  quote: string,
): LogSpot | undefined {
  const words = quote.replace(/…$/, '').trim()
  if (!words) return undefined
  for (const step of steps.toReversed()) {
    const at = step.lines.findLastIndex((chunk) =>
      shownText(chunk).includes(words),
    )
    if (at !== -1) return { step: step.name, line: at + 1 }
  }
  return undefined
}

/** The whole log as a file: every line, markers left out. */
export function logText(chunks: ReadonlyArray<BuildLogChunk>): string {
  return chunks
    .filter((chunk) => !chunk.content.startsWith(MARKER))
    .map(shownText)
    .join('\n')
}
