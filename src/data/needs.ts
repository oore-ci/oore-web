// What needs someone now. One list feeds Home's "Needs attention" and the
// bell, so the two never disagree. Everything here is a plain
// function of answers the daemon gave; `use-needs.ts` asks the questions.
import type {
  ApprovalRequest,
  Build,
  BuildInsightsResponse,
  FirebaseAppRead,
  InboxItem,
  OperatorIncident,
  Pipeline,
  RecentFeedback,
  Release,
  RunnerPolicyBlockReason,
  StoreAppVitals,
  StoreProblem,
} from '@oore/client/models'
import type { App } from '../kit'
import { askedOf } from './approval-subject'
import { overLine, overNumbers, storeName } from './health'
import { links } from './links'
import { trouble } from './pipelines'
import {
  crashLine,
  movingReleases,
  percent,
  placeOf,
  releaseSays,
  releaseState,
} from './releases'
import type { SigningExpiry } from './signing-expiry'
import type { TestflightExpiry } from './testflight-expiry'
import { needsSomeone, problemOf } from './store-status'
import { DAY, span } from './time'
import { joinMeta, sentence } from './words'

/**
 * What does the most harm stands first: what people already have, then what
 * is about to stop, then what does not get made, then what only waits.
 */
export const HARM = {
  /** A source that did not answer: the list below may not be all. */
  unknown: 0,
  /** A release that was refused, blocked or halted. */
  stopped: 1,
  /** A store's limit was reached. */
  limit: 2,
  /** Signing or TestFlight that ends within a week. */
  ending: 3,
  /** Builds that fail, or cannot start. */
  failing: 4,
  /** Someone waits for an answer. */
  waiting: 5,
  /** Good to know, with days to spare. */
  later: 6,
  /** It landed after the list was drawn, and pushes nothing down. */
  late: 7,
} as const

export interface Need {
  key: string
  harm: (typeof HARM)[keyof typeof HARM]
  /** `bad`: something is broken or stopped. `need`: it waits for a person. */
  is: 'bad' | 'need'
  /** The mark it wears where that says more: a stopped rollout's pause. */
  mark?: 'halted'
  title: string
  /** The title on the app's own page, which already names the app. */
  here?: string
  meta: string
  /** Since when, in seconds. */
  at?: number
  /** The app it is about, drawn as its cover. */
  app?: App
  /** The build that explains it, for the row that opens on it. */
  buildId?: string
  /** The one thing to do about it, and where. Absent until that screen exists. */
  verb: string
  href: string | undefined
  /**
   * Set on what only informs: the name it is put away under. A newer note
   * has another name, so it shows again.
   */
  note?: string
  /**
   * What the bell remembers it by, where its key alone would hide news: the
   * build that failed last, say. A row for many apps has one of each.
   */
  news?: ReadonlyArray<string>
  /** The day it runs out, in seconds. */
  until?: number
  /** What it shares with the same trouble in other apps. */
  cause?: string
  /** It says that something did not load: it offers to ask again. */
  again?: boolean
}

/** A week is enough to replace a certificate before builds stop. */
const SOON = 7 * DAY
/** What the bell remembers a need by. */
export const newsOf = (need: Need): ReadonlyArray<string> =>
  need.news ?? [need.key]

/** So many apps with one trouble are one thing to deal with. */
const SHARED = 4
const EXCERPT = 90
const ACTIVE = new Set<Build['status']>([
  'queued',
  'scheduled',
  'assigned',
  'running',
])
const BLOCK_REASON = {
  instance_paused: 'Direct runner paused',
  repository_unavailable: "Oore can't check out the source",
} satisfies Record<RunnerPolicyBlockReason, string>

const INCIDENT_SUFFIX = new Map<string, string>([
  ['expired', 'credential expired'],
  ['expiring', 'credential expires soon'],
  ['refresh_failed', 'credential could not be refreshed'],
  ['rejected', 'rejected its credential'],
  ['low_disk', 'is low on disk space'],
])

/** An app the daemon may have left unnamed. */
const appOf = (id: string, name?: string | null): App => ({
  id,
  name: name ?? 'App',
})
const waiting = (n: number) =>
  n === 1 ? '1 build waiting' : `${n} builds waiting`
const inDays = (at: number, now: number) => {
  const days = Math.max(1, Math.round((at - now) / DAY))
  return days === 1 ? 'expires tomorrow' : `expires in ${days} days`
}

function groupBy<T>(
  items: ReadonlyArray<T>,
  keyOf: (item: T) => string | undefined,
): Map<string, Array<T>> {
  const map = new Map<string, Array<T>>()
  for (const item of items) {
    const key = keyOf(item)
    if (key === undefined) continue
    const bucket = map.get(key)
    if (bucket) bucket.push(item)
    else map.set(key, [item])
  }
  return map
}

/** Builds that wait on something a person has to fix, oldest first. */
export const blockedBuilds = (builds: ReadonlyArray<Build>): Array<Build> =>
  builds
    .filter((b) => ACTIVE.has(b.status) && b.runner_policy_block_reason)
    .sort((a, b) => a.queued_at - b.queued_at)

export const noRunnerNeed = (): Need => ({
  key: 'no-runner',
  harm: HARM.failing,
  is: 'bad',
  title: 'No runner is online',
  meta: 'Builds wait until one checks in',
  verb: 'Runners',
  href: links.runners(),
})

/**
 * An instance-wide pause is one cause with one fix, so it is one item; any
 * other block is one item per app.
 */
export function blockedNeeds(blocked: ReadonlyArray<Build>): Array<Need> {
  const found: Array<Need> = []
  const paused = blocked.filter(
    (b) => b.runner_policy_block_reason === 'instance_paused',
  )
  if (paused[0]) {
    found.push({
      key: 'instance-paused',
      harm: HARM.failing,
      is: 'bad',
      title: 'Mac builds are paused',
      meta: waiting(paused.length),
      at: paused[0].queued_at,
      verb: 'Resume',
      href: links.runners(),
    })
  }
  for (const builds of groupBy(blocked, (b) =>
    b.runner_policy_block_reason === 'instance_paused'
      ? undefined
      : b.project_id,
  ).values()) {
    const oldest = builds[0]
    const reason = oldest.runner_policy_block_reason
    found.push({
      key: `blocked-${oldest.project_id}`,
      harm: HARM.failing,
      is: 'bad',
      title: `${oldest.context?.project_name ?? oldest.project_id} builds are blocked`,
      here: 'Builds are blocked',
      meta: joinMeta(reason && BLOCK_REASON[reason], waiting(builds.length)),
      at: oldest.queued_at,
      verb: 'Open',
      href: links.build(oldest.id),
      app: appOf(oldest.project_id, oldest.context?.project_name),
    })
  }
  return found
}

/** Pipelines of one app whose file cannot be built from. */
export const pipelineNeeds = (
  pipelines: ReadonlyArray<Pipeline>,
): Array<Need> =>
  pipelines.flatMap((pipeline) => {
    const what = pipeline.enabled && trouble(pipeline)
    if (!what) return []
    const title = `${pipeline.name} cannot build`
    return [
      {
        key: `pipeline-${pipeline.id}`,
        harm: HARM.failing,
        is: 'bad' as const,
        title,
        meta: what,
        verb: 'Open',
        href: `${links.pipeline(pipeline.project_id, pipeline.id)}?tab=settings`,
      },
    ]
  })

/** How many `failing_pipelines` an older daemon sends, whatever is asked. */
const FAILING_SENT = 5
/** How many are asked for, the most a newer one names. */
export const FAILING_ASKED = 200

/**
 * One item per app whose newest verdict, in some pipeline, is a failure. A
 * daemon that names only the first few leaves the rest unsaid, so the apps
 * whose last build failed join them, and the list says that more may be
 * missing.
 */
export function failingNeeds(
  insights: Pick<BuildInsightsResponse, 'failing_pipelines' | 'projects'>,
  /** How many the daemon names at most. */
  most = FAILING_SENT,
): Array<Need> {
  const { failing_pipelines: pipelines, projects } = insights
  const named = [
    ...groupBy(pipelines, (p) =>
      p.current_streak === 0 ? undefined : p.project_id,
    ).values(),
  ].flatMap((failing) => {
    const worst = failing[0]
    const streak =
      worst.current_streak > 1
        ? `failed ${worst.current_streak} in a row`
        : 'last build failed'
    const where =
      failing.length === 1
        ? `${worst.pipeline_name} ${streak}`
        : `${failing.length} pipelines failing`
    return [
      {
        ...failingApp(worst.project_id, worst.project_name),
        meta: where,
        at: Math.max(...failing.map((each) => each.last_failed_at)),
        buildId: worst.last_failed_build_id,
        news: failing.map((each) => `failed-${each.last_failed_build_id}`),
        href: links.build(worst.last_failed_build_id),
      } satisfies Need,
    ]
  })
  // They come worst first, so a last one that passes again ends the list.
  const cut =
    pipelines.length >= most &&
    pipelines.every((each) => each.current_streak > 0)
  if (!cut) return named
  const known = new Set(pipelines.map((each) => each.project_id))
  const others = projects.filter(
    (app) =>
      !known.has(app.project_id) &&
      (app.last_status === 'failed' || app.last_status === 'timed_out'),
  )
  return [
    ...named,
    ...others.map((app): Need => ({
      ...failingApp(app.project_id, app.project_name),
      meta: 'last build failed',
      at: app.last_finished_at,
      href: links.appBuilds(app.project_id),
    })),
    {
      key: MORE_FAILING,
      harm: HARM.failing,
      is: 'need',
      title: 'Other builds may be failing',
      meta: `Oore names the first ${most} pipelines`,
      verb: 'Open',
      href: links.failedBuilds(),
      cause: 'failing',
    },
  ]
}

const MORE_FAILING = 'failing-more'

const failingApp = (id: string, name: string) => ({
  key: `failing-${id}`,
  harm: HARM.failing,
  is: 'bad' as const,
  title: `${name} builds are failing`,
  here: 'Builds are failing',
  verb: 'Open',
  app: appOf(id, name),
  cause: 'failing',
})

export const incidentNeed = (incident: OperatorIncident): Need => ({
  key: `incident-${incident.id}`,
  news: [`incident-${incident.id}-${incident.reason}`],
  harm: incident.severity === 'critical' ? HARM.failing : HARM.later,
  is: incident.severity === 'critical' ? 'bad' : 'need',
  title: `${incident.resource_name} ${INCIDENT_SUFFIX.get(incident.reason) ?? 'needs attention'}`,
  meta: incident.repair_action,
  at: incident.first_occurrence_at,
  verb: 'Fix',
  href: links.repair(incident.repair_url),
})

/**
 * Signing that stops working soon: 30 and 7 days ahead, and once expired.
 * A certificate and its profiles usually run out together, so what expires
 * in one identity in the same stretch is one item.
 */
export function signingNeeds(
  expiring: ReadonlyArray<SigningExpiry>,
  projectNames: ReadonlyMap<string, string>,
  now: number,
): Array<Need> {
  return [
    ...groupBy(
      expiring,
      (i) => `${i.projectId}:${i.pipelineId ?? i.identityName}:${i.band}`,
    ).entries(),
  ].flatMap(([key, items]) => {
    const first = items[0]
    const app = first.appName ?? projectNames.get(first.projectId) ?? 'An app'
    const when =
      first.band === 'expired' ? 'expired' : inDays(first.expiresAt, now)
    const profiles = items.filter((i) => i.what.startsWith('Profile')).length
    const alone = items.length === 1
    const what = alone
      ? `${first.what[0].toLowerCase()}${first.what.slice(1)}`
      : `${first.identityName} signing`
    const phrase = `${what} ${when}`
    const certificate = items.find((i) => i.what.includes('certificate'))
    const week = first.expiresAt - now <= SOON
    return [
      {
        harm: week ? HARM.ending : HARM.later,
        until: first.expiresAt,
        cause:
          certificate &&
          `certificate ${Math.floor(certificate.expiresAt / DAY)}`,
        key: `signing-${alone ? first.key : key}`,
        news: items.map((item) => `signing-${item.key}-${item.band}`),
        is: first.band === 'month' ? 'need' : 'bad',
        title: `${app} ${phrase}`,
        here: sentence(phrase),
        meta: alone
          ? first.identityName
          : joinMeta(
              profiles < items.length && 'certificate',
              profiles === 1 && '1 profile',
              profiles > 1 && `${profiles} profiles`,
            ),
        verb: 'Replace',
        href: links.appCredentials(first.projectId),
        app: { id: first.projectId, name: app },
      } satisfies Need,
    ]
  })
}

/** TestFlight builds testers are about to lose, or just lost. */
export function testflightNeeds(
  expiring: ReadonlyArray<TestflightExpiry>,
  now: number,
): Array<Need> {
  return expiring.map(({ release: r, expiresAt, band }) => {
    const when = band === 'expired' ? 'has expired' : inDays(expiresAt, now)
    const week = expiresAt - now <= SOON
    const version = r.version_name
      ? `${r.version_name}${r.version_code == null ? '' : ` (${r.version_code})`}`
      : 'build'
    return {
      key: `testflight-${r.project_id}-${r.track}`,
      news: [`testflight-${r.id}-${band}`],
      harm: week ? HARM.ending : HARM.later,
      until: expiresAt,
      is: week ? 'bad' : 'need',
      title: `${r.project_name ?? 'An app'} TestFlight ${version} ${when}`,
      here: `TestFlight ${version} ${when}`,
      meta: joinMeta(r.track, 'send testers a new build'),
      verb: 'Open',
      href: links.release(r.id),
      app: appOf(r.project_id, r.project_name),
    }
  })
}

/** One item per build testers wrote about in the last two days. */
export function feedbackNeeds(
  recent: ReadonlyArray<RecentFeedback>,
): Array<Need> {
  return [...groupBy(recent, (i) => i.feedback.build_id).entries()].map(
    ([buildId, notes]) => {
      const newest = notes.reduce((a, b) =>
        b.feedback.created_at > a.feedback.created_at ? b : a,
      )
      const count =
        notes.length === 1 ? 'a tester note' : `${notes.length} tester notes`
      const msg = newest.feedback.message.trim()
      const excerpt =
        msg.length > EXCERPT ? `${msg.slice(0, EXCERPT - 1)}…` : msg
      return {
        key: `feedback-${buildId}`,
        news: [`feedback-${newest.feedback.id}`],
        harm: HARM.later,
        is: 'need',
        title: `${newest.project_name} #${newest.build_number} has ${count}`,
        here: `#${newest.build_number} has ${count}`,
        meta: excerpt,
        at: newest.feedback.created_at,
        verb: 'Read',
        href: links.build(buildId),
        app: appOf(newest.project_id, newest.project_name),
        note: `feedback-${buildId}-${newest.feedback.created_at}`,
      }
    },
  )
}

/** A rollout that goes on over its crash limit is red for that alone. */
function saysTrouble(r: Release, now: number) {
  if (r.state !== 'rolling' || r.health !== 'breached')
    return releaseSays(r, now)
  const crashes = crashLine(r)
  return {
    title: `${r.version_name ?? 'A build'} is over its crash limit`,
    meta: joinMeta(
      placeOf(r),
      percent(r.rollout_fraction),
      crashes && `crash rate ${crashes}`,
    ),
  }
}

/** Releases that stopped on their way, and stay so until someone acts. */
export const releaseNeeds = (
  releases: ReadonlyArray<Release>,
  now: number,
): Array<Need> =>
  movingReleases(releases).flatMap((r) => {
    if (releaseState(r) !== 'bad') return []
    const { title, meta } = saysTrouble(r, now)
    return [
      {
        key: `release-${r.id}`,
        news: [`release-${r.id}-${r.state}-${r.health}`],
        harm: HARM.stopped,
        is: 'bad' as const,
        mark: r.state === 'halted' ? ('halted' as const) : undefined,
        title: `${r.project_name ?? 'An app'} ${title}`,
        here: title,
        meta,
        at: r.updated_at,
        verb: 'Open',
        href: links.release(r.id),
        app: appOf(r.project_id, r.project_name),
      },
    ]
  })

/** Crashes or ANRs that reached the store's limit, by the number over it. */
export const healthNeeds = (apps: ReadonlyArray<StoreAppVitals>): Array<Need> =>
  apps.flatMap((app) => {
    const over = overLine(app)
    if (!over) return []
    return [
      {
        key: `health-${app.store}-${app.project_id}-${app.app_identifier}`,
        harm: HARM.limit,
        is: 'bad' as const,
        title: `${app.project_name} is ${over}`,
        here: sentence(over),
        meta: joinMeta(storeName(app), overNumbers(app)),
        verb: 'Open',
        href: links.appHealth(app.project_id),
        app: appOf(app.project_id, app.project_name),
        cause: 'limit',
      },
    ]
  })

/** One place Oore reads an app's numbers from. */
interface ReadOf {
  key: string
  projectId: string
  projectName: string
  /** "Google Play", or "Firebase". */
  store: string
  problem: StoreProblem | undefined
  /** When it was last read, if ever. */
  at?: number
}

/**
 * What Oore cannot read. A refused account is told at once, for nothing but
 * a person changes that, and builds may not publish with it either. What may
 * pass by itself is told once the numbers are a day old.
 */
const unreadable = (reads: ReadonlyArray<ReadOf>, now: number): Array<Need> =>
  reads.flatMap(({ at, key, problem, projectId, projectName, store }) => {
    if (!problem) return []
    const waits = !needsSomeone(problem)
    if (waits && at && now - at < DAY) return []
    const title = `cannot be read on ${store}`
    return [
      {
        key: `refused-${key}`,
        news: [`refused-${key}-${problem.code}`],
        harm: HARM.later,
        is: 'need' as const,
        title: `${projectName} ${title}`,
        here: sentence(title),
        meta: problem.message,
        at,
        verb: 'Open',
        // Firebase is connected where its numbers are.
        href:
          waits || store === 'Firebase'
            ? links.appHealth(projectId)
            : links.appStores(projectId),
        app: appOf(projectId, projectName),
        cause: `refused ${store}`,
      },
    ]
  })

export const refusalNeeds = (
  apps: ReadonlyArray<StoreAppVitals>,
  now: number,
): Array<Need> =>
  unreadable(
    apps.map((app) => ({
      key: `${app.store}-${app.project_id}-${app.app_identifier}`,
      projectId: app.project_id,
      projectName: app.project_name,
      store: storeName(app),
      problem: problemOf(app),
      at: app.refreshed_at ?? undefined,
    })),
    now,
  )

/** Two phones of one app that Firebase refuses are one trouble. */
export const firebaseNeeds = (
  apps: ReadonlyArray<FirebaseAppRead>,
  now: number,
): Array<Need> => {
  const seen = new Set<string>()
  return unreadable(
    apps.map((app) => ({
      key: `firebase-${app.project_id}`,
      projectId: app.project_id,
      projectName: app.project_name,
      store: 'Firebase',
      problem: problemOf(app),
      at: app.status.checked_at ?? undefined,
    })),
    now,
  ).filter((need) => !seen.has(need.key) && seen.add(need.key))
}

/** Builds and releases that wait for this person's approval. */
export const approvalNeeds = (inbox: ReadonlyArray<InboxItem>): Array<Need> =>
  inbox
    .filter((i) => i.kind === 'approval')
    .map((i) => ({
      key: `approval-${i.id}`,
      harm: HARM.waiting,
      is: 'need',
      title: `${i.project_name} ${i.title.replace(/^Build /, 'build ')}`,
      here: i.title,
      meta: i.detail ?? '',
      at: i.at,
      buildId: i.release_id ? undefined : (i.build_id ?? undefined),
      verb: 'Review',
      href: i.release_id
        ? links.release(i.release_id)
        : i.build_id
          ? links.build(i.build_id)
          : undefined,
      app: appOf(i.project_id, i.project_name),
    }))

/** Calls from agents that this person may approve or deny. */
export const agentNeeds = (
  requests: ReadonlyArray<ApprovalRequest>,
  now: number,
  releases: ReadonlyArray<Release> = [],
): Array<Need> =>
  requests
    .filter((r) => r.status === 'pending' && r.can_decide)
    .map((r) => ({ r, asked: askedOf(r, releases) }))
    .map(({ r, asked }) => ({
      key: `agent-${r.id}`,
      harm: HARM.waiting,
      is: 'need',
      title: `${r.token_name} asks to ${asked[0]?.toLowerCase()}${asked.slice(1)}`,
      here: asked,
      // The title already says who asks. An answer that comes too late is none.
      meta:
        r.expires_at > now ? `${span(r.expires_at - now)} left to answer` : '',
      at: r.created_at,
      verb: 'Review',
      href: links.approval(r.id),
      app: r.project_id ? appOf(r.project_id, r.project_name) : undefined,
    }))

/** Newest first, then what has no time of its own, what ends first leading. */
const inOrder = (a: Need, b: Need) =>
  a.harm - b.harm ||
  (b.at ?? 0) - (a.at ?? 0) ||
  (a.until ?? Number.MAX_SAFE_INTEGER) - (b.until ?? Number.MAX_SAFE_INTEGER)

/**
 * The rest, for Home and an app: the bell and Approvals already list what
 * waits for a yes, and the build or release itself asks for it.
 */
export const withoutApprovals = (needs: ReadonlyArray<Need>): Array<Need> =>
  needs.filter((need) => !/^(approval|agent)-/.test(need.key))

/** The most harm first. */
export const ranked = (found: ReadonlyArray<Need>): Array<Need> =>
  found.toSorted(inOrder)

/** "Harbor Rides, Cedar Wallet and 11 more". */
function names(all: ReadonlyArray<string>, most: number): string {
  if (all.length <= most + 1) {
    const last = all.at(-1) ?? ''
    return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${last}` : last
  }
  return `${all.slice(0, most).join(', ')} and ${all.length - most} more`
}

/** What a shared trouble is called, and the page that lists its apps. */
function shared(cause: string, apps: number, first: Need, now: number) {
  if (cause === 'failing') {
    return {
      title: `${apps} apps have failing builds`,
      href: links.failedBuilds(),
    }
  }
  if (cause === 'limit') {
    return {
      title: `${apps} apps over a store limit`,
      href: links.storesOver(),
    }
  }
  if (cause.startsWith('refused')) {
    return {
      title: `${cause.slice('refused '.length)} refuses ${apps} apps`,
      href: cause.endsWith('Firebase')
        ? links.apps()
        : links.storesUnreadable(),
    }
  }
  const ends = first.until ?? now
  const when = ends <= now ? 'expired' : inDays(ends, now)
  return {
    title: `Certificate ${when}, ${apps} apps`,
    href: links.storeAccounts(),
  }
}

/**
 * One trouble in four or more apps is one row: it has one cause, and thirteen
 * rows of it would hide the rest.
 */
export function folded(found: ReadonlyArray<Need>, now: number): Array<Need> {
  const gone = new Set<Need>()
  const rows: Array<Need> = []
  for (const [cause, all] of groupBy(found, (need) => need.cause)) {
    const apps = new Map(
      all.flatMap((need) => (need.app ? [[need.app.id, need.app.name]] : [])),
    )
    const first = all.find((need) => need.app)
    if (!first || apps.size < SHARED) continue
    for (const need of all) gone.add(need)
    const { title, href } = shared(cause, apps.size, first, now)
    const some = all.some((need) => need.key === MORE_FAILING)
    const times = all.flatMap((need) => need.at ?? [])
    rows.push({
      key: `shared-${cause}`,
      news: all.flatMap(newsOf),
      harm: first.harm,
      is: first.is,
      // The daemon names only some of them, so no number is claimed.
      title: some ? 'Several apps have failing builds' : title,
      meta: some
        ? `${[...apps.values()].slice(0, 2).join(', ')} and others`
        : names([...apps.values()], 2),
      at: times.length > 0 ? Math.max(...times) : undefined,
      until: first.until,
      verb: 'Open',
      href,
    })
  }
  return ranked([...found.filter((need) => !gone.has(need)), ...rows])
}

/** The row that stands first when the list may not be all. */
export function unknownNeed(sources: ReadonlyArray<string>): Array<Need> {
  if (sources.length === 0) return []
  const said = names(sources, 2)
  return [
    {
      key: 'unknown',
      harm: HARM.unknown,
      is: 'need',
      title: `${said[0]?.toUpperCase()}${said.slice(1)} did not load`,
      meta: '',
      verb: 'Try again',
      href: undefined,
      again: true,
    },
  ]
}

/** How many things need someone. What did not load is not one of them. */
export const counted = (needs: ReadonlyArray<Need>): number =>
  needs.filter((need) => !need.again).length

/** Without the notes that were put away. Nothing else can be. */
export const unread = (
  found: ReadonlyArray<Need>,
  dismissed: ReadonlyArray<string>,
): Array<Need> =>
  found.filter((need) => !need.note || !dismissed.includes(need.note))
