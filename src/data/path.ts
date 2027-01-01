// The path an app's builds take to everyone: its steps in order, who lets a
// release through each one, and how fast it opens to people there.
import type {
  EnvironmentApprovers,
  EnvironmentApproversInput,
  NotificationChannel,
  ProjectEnvironment,
  ProjectMember,
  ReleasePolicy,
  ReleaseStore,
} from '@oore/client/models'
import { percent, storeLines } from './releases'

const PERCENT = 100
const USUAL_HOURS = 24
const USUAL_EARLY_DAY = 3

export const STORES = [
  { id: 'google_play', title: 'Google Play' },
  { id: 'app_store', title: 'App Store' },
] satisfies Array<{ id: ReleaseStore; title: string }>

export const PLAY_TRACKS = [
  { id: 'internal', title: 'Internal testing' },
  { id: 'closed', title: 'Closed testing' },
  { id: 'open', title: 'Open testing' },
  { id: 'production', title: 'Production' },
]
/** Google's own name for open testing, which a step can go by too. */
const PLAY_OPEN = 'beta'
/** The App Store itself; any other track is a TestFlight group's name. */
export const APP_STORE = 'app_store'
export const APPLE_TRACKS = [
  { id: 'testflight', title: 'TestFlight group' },
  { id: APP_STORE, title: 'App Store' },
]

/** Who lets a release through a step, as people pick it. */
export const APPROVERS = [
  { id: 'maintainers', title: 'Maintainers' },
  { id: 'developers', title: 'Developers and maintainers' },
  { id: 'maintainers-and', title: 'Maintainers and chosen people' },
  { id: 'chosen', title: 'Only chosen people' },
] as const
type Approvers = (typeof APPROVERS)[number]['id']

/** Whether people are picked by name. */
export const byName = (by: Approvers): boolean =>
  by === 'maintainers-and' || by === 'chosen'

export interface StepEdit {
  /** Absent while the step is new. */
  id: string | undefined
  name: string
  store: ReleaseStore
  /** One of the store's own tracks, or 'testflight'. */
  track: string
  /** The TestFlight group, or a Play track with a name of its own. */
  group: string
  approval: boolean
  approvedBy: Approvers
  /** The users picked by name, by id. */
  approvers: Array<string>
  /** "5, 20, 50, 100". */
  shares: string
  hours: number
  /** In percent; 0 for no limit. */
  crashes: number
  review: boolean
  /** The channel that hears about the step; '' for every matching one. */
  channel: string
  /** The channel it has now. Only a change is sent. */
  channelNow: string
  /** App Store: to everyone before Apple's seven days are over, if healthy. */
  early: boolean
  /** The first day of the seven it may do so. */
  earlyDay: number
  /** Seconds of hang an hour; 0 until someone types a limit. */
  earlyHangs: number
  /** Milliseconds to the first frame; 0 until someone types a limit. */
  earlyLaunch: number
}

export const newStep = (): StepEdit => ({
  id: undefined,
  name: '',
  store: 'google_play',
  track: 'internal',
  group: '',
  approval: false,
  approvedBy: 'maintainers',
  approvers: [],
  shares: '100',
  hours: USUAL_HOURS,
  crashes: 0,
  review: true,
  channel: '',
  channelNow: '',
  early: false,
  earlyDay: USUAL_EARLY_DAY,
  earlyHangs: 0,
  earlyLaunch: 0,
})

/** Without a role or a name, any maintainer may. */
function approversOf(
  now: EnvironmentApprovers,
): Pick<StepEdit, 'approvedBy' | 'approvers'> {
  const approvers = now.users.map((user) => user.user_id)
  if (now.role === 'developer') return { approvedBy: 'developers', approvers }
  if (approvers.length === 0) return { approvedBy: 'maintainers', approvers }
  return {
    approvedBy: now.role === 'maintainer' ? 'maintainers-and' : 'chosen',
    approvers,
  }
}

/** Who may approve, to send. Nothing while it stays the same. */
export function approversSent(
  edit: StepEdit,
  now?: EnvironmentApprovers,
): EnvironmentApproversInput | undefined {
  const was = now ? approversOf(now) : newStep()
  const same =
    was.approvedBy === edit.approvedBy &&
    (!byName(edit.approvedBy) ||
      (was.approvers.length === edit.approvers.length &&
        was.approvers.every((id) => edit.approvers.includes(id))))
  if (same) return undefined
  const user_ids = byName(edit.approvedBy) ? edit.approvers : []
  if (edit.approvedBy === 'maintainers') return {}
  if (edit.approvedBy === 'chosen') return { user_ids }
  return {
    role: edit.approvedBy === 'developers' ? 'developer' : 'maintainer',
    user_ids,
  }
}

/** The people who can be picked: a viewer of the app cannot approve. */
export function approverOptions(
  members: ReadonlyArray<
    Pick<ProjectMember, 'role' | 'user_display_name' | 'user_email' | 'user_id'>
  >,
  now: EnvironmentApprovers | undefined,
): Array<{ id: string; title: string }> {
  const may = members
    .filter((member) => member.role !== 'viewer')
    .map((member) => ({
      id: member.user_id,
      title: member.user_display_name || member.user_email,
    }))
  const listed = new Set(may.map((each) => each.id))
  const kept = (now?.users ?? [])
    .filter((user) => !listed.has(user.user_id))
    .map((user) => ({ id: user.user_id, title: user.email }))
  return [...may, ...kept]
}

/** "Maintainers", "dana@example.com", "3 people". */
function approverLine(now: EnvironmentApprovers): string {
  const { approvedBy, approvers } = approversOf(now)
  const people =
    approvers.length === 1
      ? (now.users[0]?.email ?? '')
      : `${approvers.length} people`
  if (approvedBy === 'chosen') return people
  return approvedBy === 'maintainers-and'
    ? `Maintainers, ${people}`
    : approvedBy === 'developers'
      ? 'Developers'
      : 'Maintainers'
}

const isApple = (store: ReleaseStore) => store === 'app_store'

export function stepEdit(step: ProjectEnvironment): StepEdit {
  const known = PLAY_TRACKS.some((track) => track.id === step.track)
  const group =
    isApple(step.store) && step.track !== APP_STORE ? step.track : ''
  const {
    steps,
    interval_hours: hours,
    crash_rate_threshold: crashes,
    phased_release_policy: early,
  } = step.rollout_policy
  return {
    id: step.id,
    name: step.name,
    store: step.store,
    track: isApple(step.store)
      ? step.track === APP_STORE
        ? APP_STORE
        : 'testflight'
      : known
        ? step.track
        : step.track === PLAY_OPEN
          ? 'open'
          : 'closed',
    group: group || (known || isApple(step.store) ? '' : step.track),
    approval: step.approval_required,
    ...approversOf(step.approvers),
    shares: (steps ?? [1]).map((share) => round(share * PERCENT)).join(', '),
    hours: hours ?? USUAL_HOURS,
    crashes: round((crashes ?? 0) * PERCENT),
    review: step.submit_for_review ?? false,
    channel: step.notification_channel?.id ?? '',
    channelNow: step.notification_channel?.id ?? '',
    early: Boolean(early),
    earlyDay: early?.min_day ?? USUAL_EARLY_DAY,
    earlyHangs: early?.max_hang_rate ?? 0,
    earlyLaunch: early?.max_launch_time_ms ?? 0,
  }
}

/** Where a step's news can go: a channel for every app, or for this one. */
export function channelOptions(
  channels: ReadonlyArray<
    Pick<NotificationChannel, 'enabled' | 'id' | 'name' | 'project_id'>
  >,
  projectId: string,
  /** The channel the step has, which stays on the list whatever became of it. */
  now?: ProjectEnvironment['notification_channel'],
): Array<{ id: string; title: string }> {
  const fits = channels.filter(
    (channel) => !channel.project_id || channel.project_id === projectId,
  )
  const kept = now && !fits.some((channel) => channel.id === now.id)
  return [
    { id: '', title: 'Every matching channel' },
    ...[...fits, ...(kept ? [now] : [])].map((channel) => ({
      id: channel.id,
      title: channel.enabled ? channel.name : `${channel.name} (turned off)`,
    })),
  ]
}

/** What to send for the channel: nothing while it stays the same. */
export const channelSent = (edit: StepEdit): string | undefined =>
  edit.channel === edit.channelNow ? undefined : edit.channel

const round = (value: number) => Math.round(value * 100) / 100

/** The shares of a rollout as fractions, or nothing when they do not climb. */
export function sharesOf(text: string): Array<number> | undefined {
  const shares = text
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((share) => Number(share.replace('%', '')))
  const climbs = shares.every(
    (share, index) => share > (shares[index - 1] ?? 0) && share <= PERCENT,
  )
  if (shares.length === 0 || !climbs) return undefined
  const whole = shares.at(-1) === PERCENT ? shares : [...shares, PERCENT]
  return whole.map((share) => share / PERCENT)
}

/** Opens to a share of its people at a time. Testers all get it at once. */
export const isStaged = (edit: Pick<StepEdit, 'store' | 'track'>): boolean =>
  isApple(edit.store)
    ? edit.track === APP_STORE
    : edit.track === 'production' || edit.track === 'open'

/** A new step goes by its group or its track until it is given a name. */
export function named(edit: StepEdit): StepEdit {
  if (edit.id || edit.name.trim()) return edit
  const tracks = isApple(edit.store) ? APPLE_TRACKS : PLAY_TRACKS
  const own = edit.track === APP_STORE ? '' : edit.group.trim()
  const track = tracks.find((each) => each.id === edit.track)?.title ?? ''
  return { ...edit, name: own || track }
}

type Wrong = [key: keyof StepEdit, says: string]

export function stepError(edit: StepEdit): Wrong | undefined {
  if (edit.name.trim() === '') return ['name', 'Name the step']
  if (isApple(edit.store) && edit.track !== APP_STORE && !edit.group.trim()) {
    return ['group', 'Add the TestFlight group']
  }
  if (edit.approval && byName(edit.approvedBy) && edit.approvers.length === 0) {
    return ['approvers', 'Choose at least one person']
  }
  if (!isStaged(edit)) return undefined
  const shares = sharesOf(edit.shares)
  if (!shares) return ['shares', 'Use rising shares, such as 5, 20, 100']
  if (!goesEarly(edit)) return undefined
  // One share for everyone means there is no phased release to cut short.
  if (shares.length === 1) return ['shares', 'Add a share below 100']
  if (edit.earlyDay < 2 || edit.earlyDay > 6 || edit.earlyDay % 1 !== 0) {
    return ['earlyDay', 'Use a day from 2 to 6']
  }
  if (!(edit.earlyHangs > 0)) return ['earlyHangs', 'Type a limit']
  return edit.earlyLaunch > 0 ? undefined : ['earlyLaunch', 'Type a limit']
}

/** Only Apple's own schedule can be cut short this way. */
const goesEarly = (edit: StepEdit): boolean =>
  isApple(edit.store) && edit.track === APP_STORE && edit.early

export function policy(edit: StepEdit): ReleasePolicy {
  if (!isStaged(edit)) return { steps: [1] }
  return {
    steps: sharesOf(edit.shares) ?? [1],
    interval_hours: Math.max(1, edit.hours),
    crash_rate_threshold: edit.crashes > 0 ? edit.crashes / PERCENT : undefined,
    phased_release_policy: goesEarly(edit)
      ? {
          min_day: edit.earlyDay,
          max_hang_rate: edit.earlyHangs,
          max_launch_time_ms: edit.earlyLaunch,
        }
      : undefined,
  }
}

export const trackOf = (edit: StepEdit) => edit.group.trim() || edit.track

/** Only an App Store step goes to review; the daemon refuses it elsewhere. */
export const goesToReview = (edit: StepEdit): boolean =>
  isApple(edit.store) && edit.track === APP_STORE && edit.review

/** "Beta testers" is "beta-testers" to the daemon. */
export function keyOf(name: string, taken: ReadonlyArray<string>): string {
  const plain =
    name
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, '-')
      .replaceAll(/^[^a-z]+|-+$/g, '') || 'step'
  let key = plain
  for (let n = 2; taken.includes(key); n += 1) key = `${plain}-${n}`
  return key
}

/** What a step does, a fact at a time. What is not set is not there. */
export function stepFacts(step: ProjectEnvironment) {
  const { steps = [1], interval_hours: hours } = step.rollout_policy
  const crashes = step.rollout_policy.crash_rate_threshold
  const edit = stepEdit(step)
  const staged = isStaged(edit) && steps.length > 1
  return {
    ...storeLines(step),
    rollout: staged ? steps.map(percent).join(', ') : undefined,
    every: staged ? `${hours ?? USUAL_HOURS}h` : undefined,
    crashes: crashes ? percent(crashes) : undefined,
    early: edit.early ? `From day ${edit.earlyDay}` : undefined,
    approval: step.approval_required ? approverLine(step.approvers) : undefined,
  }
}
