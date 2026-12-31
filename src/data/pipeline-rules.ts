// The rules a pipeline builds by: what starts it, when it runs on its own,
// who lets it through, how many run at once, and how big its apps may get.
import type {
  ApprovalPolicy,
  ConcurrencyPolicy,
  Pipeline,
  ScheduleTrigger,
  SizeBudget,
  SizeBudgetRule,
  UpdatePipelineRequest,
} from '@oore/client/models'
import { bytesOf } from './storage'
import { sentence } from './words'

const HOUR = 60
const DAY = 24 * HOUR
const WEEK = 7
const MB = 1024 * 1024
const PERCENT = 100
/** What the daemon waits for a decision when it is not told. */
const USUAL_WAIT = 168

/** How often it runs on its own. The rest is written as cron lines. */
export const TIMES = [
  { id: 'never', title: 'Never' },
  { id: 'day', title: 'Every day' },
  { id: 'weekday', title: 'Every weekday' },
  { id: 'week', title: 'Every Monday' },
  { id: 'cron', title: 'Custom (cron)' },
] as const
type Every = (typeof TIMES)[number]['id']

const DAYS = new Map<Every, ReadonlyArray<number>>([
  ['weekday', [1, 2, 3, 4, 5]],
  ['week', [1]],
])

/** The hours of a day as people pick them. */
export const HOURS = Array.from({ length: 24 }, (_, hour) => ({
  id: String(hour),
  title: `${String(hour).padStart(2, '0')}:00`,
}))

/** Which files a store takes, and so which can be given a size. */
const KINDS = [
  { id: 'aab', title: 'AAB', platform: 'android' },
  { id: 'apk', title: 'APK', platform: 'android' },
  { id: 'ipa', title: 'IPA', platform: 'ios' },
] as const

/** The events a repository can start a pipeline with. */
export const START_EVENTS = [
  { id: 'push', title: 'Pushes' },
  { id: 'pull_request', title: 'Pull requests' },
  { id: 'tag_push', title: 'Tags' },
]

export const EVERY_START = [
  ...START_EVENTS,
  { id: 'schedule', title: 'Schedules' },
  { id: 'manual', title: 'Manual' },
]

export type RulePart = 'approval' | 'limits' | 'sizes' | 'starts'

export interface RuleEdit {
  part: RulePart
  events: Array<string>
  /** Patterns as typed, separated by commas. */
  branches: string
  tags: string
  paths: string
  ignored: string
  every: Every
  hour: string
  /** A cron line each, a branch after it. */
  lines: string
  /** The branch the schedule builds; the app's own when empty. */
  branch: string
  asks: boolean
  asksFor: Array<string>
  waits: number
  replaces: boolean
  atOnce: number
  /** The largest size of each kind of file in MB; 0 for no limit. */
  sizes: ReadonlyMap<string, number>
  /** How much bigger than the last build, in percent; 0 for no limit. */
  growth: number
  fails: boolean
}

/** Saved as one: together they say when it builds. */
export const SCHEDULE = [
  'every',
  'hour',
  'lines',
  'branch',
] as const satisfies ReadonlyArray<keyof RuleEdit>

const listOf = (text: string): Array<string> =>
  text
    .split(/[,\n]/)
    .map((each) => each.trim())
    .filter(Boolean)

const DAILY = /^(\d{1,2}) (\d{1,2}) \* \* (\*|[0-7](?:[-,][0-7])*)$/

/** "1-5" and "1,2,3" as the days they mean. */
function daysOf(text: string): Array<number> | undefined {
  if (text === '*') return undefined
  return text.split(',').flatMap((part) => {
    const [from = 0, to = from] = part.split('-').map(Number)
    return Array.from({ length: to - from + 1 }, (_, at) => (from + at) % WEEK)
  })
}

const same = (one: ReadonlyArray<number>, other: ReadonlyArray<number>) =>
  one.length === other.length && one.every((day) => other.includes(day))

type When = Pick<RuleEdit, 'branch' | 'every' | 'hour' | 'lines'>

const written = (schedules: ReadonlyArray<ScheduleTrigger>): string =>
  schedules
    .map(({ cron, branch }) => [cron, branch].filter(Boolean).join(' '))
    .join('\n')

/**
 * The schedule as a time of this person's day, where it is one. Cron is in
 * UTC; `offset` is how many minutes the person is ahead of it.
 */
export function whenOf(
  schedules: ReadonlyArray<ScheduleTrigger>,
  offset: number,
): When {
  const [only] = schedules
  const lines = written(schedules)
  const never = { every: 'never' as const, hour: '3', lines, branch: '' }
  if (!only) return never
  const custom = { ...never, every: 'cron' as const }
  const [, minute, hour, days] = DAILY.exec(only.cron) ?? []
  if (schedules.length > 1 || !days) return custom
  const local = Number(hour) * HOUR + Number(minute) + offset
  const shift = Math.floor(local / DAY)
  const inDay = local - shift * DAY
  if (inDay % HOUR !== 0) return custom
  const on = daysOf(days)?.map((day) => (day + shift + WEEK) % WEEK)
  const every = on ? [...DAYS].find(([, of]) => same(of, on))?.[0] : 'day'
  return every
    ? {
        every,
        hour: String(inDay / HOUR),
        lines,
        branch: only.branch ?? '',
      }
    : custom
}

const CRON = /^(@\w+|\S+ \S+ \S+ \S+ \S+)(?: (\S+))?$/

/** The schedules to send, or nothing when a cron line cannot be read. */
export function schedulesOf(
  when: When,
  offset: number,
): Array<ScheduleTrigger> | undefined {
  if (when.every === 'never') return []
  if (when.every === 'cron') {
    const found = when.lines
      .split('\n')
      .map((line) => line.trim().replaceAll(/\s+/g, ' '))
      .filter(Boolean)
      .map((line) => CRON.exec(line))
    return found.some((line) => line === null) || found.length === 0
      ? undefined
      : found.map((line) => ({
          cron: line?.[1] ?? '',
          branch: line?.[2] ?? null,
        }))
  }
  const utc = Number(when.hour) * HOUR - offset
  const shift = Math.floor(utc / DAY)
  const inDay = utc - shift * DAY
  const days = DAYS.get(when.every)
    ?.map((day) => (day + shift + WEEK) % WEEK)
    .toSorted((a, b) => a - b)
    .join(',')
  return [
    {
      cron: `${inDay % HOUR} ${Math.floor(inDay / HOUR)} * * ${days ?? '*'}`,
      branch: when.branch.trim() || null,
    },
  ]
}

/** "Every day at 03:00". Nothing where it never runs on its own. */
export function scheduleLine(
  schedules: ReadonlyArray<ScheduleTrigger>,
  offset: number,
): string | undefined {
  const when = whenOf(schedules, offset)
  if (when.every === 'never') return undefined
  if (when.every === 'cron')
    return schedules.map((each) => each.cron).join(', ')
  const every = TIMES.find((time) => time.id === when.every)?.title
  const at = HOURS.find((hour) => hour.id === when.hour)?.title
  return [`${every} at ${at}`, when.branch].filter(Boolean).join(' on ')
}

const kindsOf = (pipeline: Pipeline) =>
  KINDS.filter(({ platform }) =>
    pipeline.execution_config.platforms.includes(platform),
  )

/** The files of this pipeline that can be given a size. */
export const sizeKinds = (pipeline: Pipeline) =>
  kindsOf(pipeline).map(({ id, title }) => ({ id, title }))

export function ruleEdit(
  pipeline: Pipeline,
  part: RulePart,
  offset: number,
): RuleEdit {
  const { approval, concurrency, size_budget: budget } = pipeline
  const { branches, events, paths, paths_ignore, schedules, tags } =
    pipeline.trigger_config
  return {
    part,
    events,
    branches: branches.join(', '),
    tags: (tags ?? []).join(', '),
    paths: (paths ?? []).join(', '),
    ignored: (paths_ignore ?? []).join(', '),
    ...whenOf(schedules ?? [], offset),
    asks: approval.required,
    asksFor: approval.events ?? [],
    waits: approval.expires_after_hours ?? USUAL_WAIT,
    replaces: concurrency.cancel_previous,
    atOnce: concurrency.max_concurrent ?? 0,
    sizes: new Map(
      budget.rules.map((rule) => [
        rule.kind,
        Math.round((rule.max_bytes ?? 0) / MB),
      ]),
    ),
    growth: growthOf(budget),
    fails: budget.mode === 'fail',
  }
}

/** The page has one number for every file. */
const growthOf = (budget: SizeBudget) =>
  Math.max(0, ...budget.rules.map((rule) => rule.max_increase_percent ?? 0))

/** What was not changed is sent as it is stored, also what no field shows. */
function budgetOf(pipeline: Pipeline, edit: RuleEdit): SizeBudget {
  const kinds = kindsOf(pipeline).map((kind): string => kind.id)
  const kept = pipeline.size_budget.rules
  const sameGrowth = edit.growth === growthOf(pipeline.size_budget)
  const rules = [...new Set([...kinds, ...kept.map((rule) => rule.kind)])].map(
    (kind): SizeBudgetRule => {
      const rule = kept.find((each) => each.kind === kind)
      return {
        ...rule,
        kind,
        max_bytes: bytesOf(edit.sizes.get(kind) ?? 0, rule?.max_bytes),
        // A kind without a rule takes the number the page shows for it.
        max_increase_percent:
          rule && sameGrowth
            ? (rule.max_increase_percent ?? null)
            : edit.growth || null,
      }
    },
  )
  return {
    mode: edit.fails ? 'fail' : 'warn',
    rules: rules.filter((rule) =>
      // No growth at all is a limit too.
      [rule.max_bytes, rule.max_increase_percent, rule.max_increase_bytes].some(
        (limit) => limit !== null && limit !== undefined,
      ),
    ),
  }
}

/** What to send for one part. The parts beside it are left as they are. */
export function ruleChanges(
  pipeline: Pipeline,
  edit: RuleEdit,
  offset: number,
): UpdatePipelineRequest {
  switch (edit.part) {
    case 'approval':
      return {
        approval: {
          required: edit.asks,
          events: edit.asksFor,
          expires_after_hours: edit.waits || null,
        },
      }
    case 'limits':
      return {
        concurrency: {
          cancel_previous: edit.replaces,
          max_concurrent: edit.atOnce || null,
        },
      }
    case 'sizes':
      return { size_budget: budgetOf(pipeline, edit) }
    case 'starts':
      return {
        trigger_config: {
          events: edit.events,
          branches: listOf(edit.branches),
          tags: listOf(edit.tags),
          paths: listOf(edit.paths),
          paths_ignore: listOf(edit.ignored),
          schedules: schedulesOf(edit, offset) ?? [],
        },
      }
  }
}

const PARTS: ReadonlyArray<RulePart> = ['starts', 'approval', 'limits', 'sizes']

/** What to send for every part that is not as it was. */
export function changedRules(
  pipeline: Pipeline,
  was: RuleEdit,
  now: RuleEdit,
  offset: number,
): UpdatePipelineRequest {
  let changed: UpdatePipelineRequest = {}
  for (const part of PARTS) {
    const sent = ruleChanges(pipeline, { ...now, part }, offset)
    const before = ruleChanges(pipeline, { ...was, part }, offset)
    if (JSON.stringify(sent) !== JSON.stringify(before)) {
      changed = { ...changed, ...sent }
    }
  }
  return changed
}

/** "Pushes and tags wait for approval". Nothing where nobody is asked. */
export function approvalLine(approval: ApprovalPolicy): string | undefined {
  if (!approval.required) return undefined
  const events = approval.events ?? []
  if (events.length === 0) return 'Every build waits for a maintainer'
  const named = events.map(
    (id) => EVERY_START.find((each) => each.id === id)?.title ?? id,
  )
  return `${named.join(', ')} wait for a maintainer`
}

export function limitsLine(policy: ConcurrencyPolicy): string | undefined {
  const most = policy.max_concurrent
  const lines = [
    most ? `${most} ${most === 1 ? 'build' : 'builds'} at once` : undefined,
    policy.cancel_previous
      ? 'a newer build cancels the older one of its branch'
      : undefined,
  ].filter(Boolean)
  const line = lines.join(', ')
  return line ? sentence(line) : undefined
}

const megabytes = (bytes: number) => `${Math.round((bytes / MB) * 10) / 10} MB`

/** "Android bundle up to 60 MB, 5% bigger at most, fails the build". */
export function sizesLine(budget: SizeBudget): string | undefined {
  const sizes = budget.rules.flatMap((rule) => {
    const title = KINDS.find(({ id }) => id === rule.kind)?.title ?? rule.kind
    return rule.max_bytes ? [`${title} up to ${megabytes(rule.max_bytes)}`] : []
  })
  const percents = budget.rules.flatMap(
    (rule) => rule.max_increase_percent ?? [],
  )
  const bytes = budget.rules.flatMap((rule) => rule.max_increase_bytes ?? [])
  if (sizes.length + percents.length + bytes.length === 0) return undefined
  return [
    ...sizes,
    percents.length > 0
      ? `${Math.min(Math.max(...percents), PERCENT * PERCENT)}% bigger at most`
      : '',
    bytes.length > 0 ? `${megabytes(Math.max(...bytes))} bigger at most` : '',
    budget.mode === 'fail' ? 'fails the build' : 'warns',
  ]
    .filter(Boolean)
    .join(', ')
}

type Wrong = [key: keyof RuleEdit, says: string]

export function ruleError(edit: RuleEdit, offset: number): Wrong | undefined {
  return edit.part === 'starts' && !schedulesOf(edit, offset)
    ? ['lines', 'Use a cron line, such as 0 3 * * 1']
    : undefined
}
