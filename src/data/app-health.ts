// An app's health in one place: the numbers of both stores beside each other,
// the lines each of them draws, and one list of the versions people have.
import type {
  Release,
  ReleaseStore,
  StoreAppVitals,
  StoreVersionUse,
  StoreVital,
  StoreVitalKind,
  VersionUse,
} from '@oore/client/models'
import type { Figure, GraphKey, GraphLine, Tone } from '../kit'
import {
  measureName,
  NEAR,
  phoneName,
  storeName,
  pointName,
  readings,
  sayMeasure,
  versionLines,
  versionName,
  type Reading,
} from './health'
import {
  CHANNELS,
  countedOf,
  latestOf,
  rolloutText,
  type Latest,
} from './release-channels'
import { installsOf } from './store-installs'
import { versionLabel } from './releases'
import { buildKey, latestShare, rateText, shareText } from './version-use'
import { joinMeta } from './words'

/** The app, or its share of devices by version. */
export type Measure = 'versions' | 'crash_free' | StoreVitalKind

export interface Drawing {
  label: string
  days: Array<string>
  keys: Array<GraphKey>
  lines: Array<GraphLine>
  say: (value: number) => string
  most?: number
  least?: number
  limit?: number
}

const TONES = [1, 2, 3, 4] as const satisfies ReadonlyArray<Tone>
/** Under this share a version is not worth a line, nor being called out. */
const SEEN = 0.01
const REST = 'Others'

const shortDay = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** A version without a name, "Code 97", is older than any that has one. */
const newestFirst = (a: string, b: string) =>
  Number(/^Code \d/.test(a)) - Number(/^Code \d/.test(b)) ||
  b.localeCompare(a, 'en', { numeric: true })

type Use = Pick<StoreVersionUse, 'store' | 'days' | 'versions'>

/** Two builds of one version in one store are told apart by their numbers. */
function namesOf(stores: ReadonlyArray<Use>) {
  const twice = new Set(
    stores.flatMap(({ versions }) =>
      versions
        .filter((version) =>
          versions.some(
            (other) =>
              other !== version && other.version_name === version.version_name,
          ),
        )
        .map((version) => version.version_name),
    ),
  )
  return (version: VersionUse) =>
    twice.has(version.version_name) ? buildKey(version) : version.version_name
}

const dayName = (day: string) => shortDay.format(Date.parse(day))

/** The days of every store at once. Theirs differ when one was read later. */
const daysOf = (stores: ReadonlyArray<Pick<Use, 'days'>>) =>
  [...new Set(stores.flatMap((store) => store.days))].toSorted()

/** What part of a store's devices has any of these versions, day by day. */
const pointsOf = (
  days: ReadonlyArray<string>,
  store: Use,
  versions: ReadonlyArray<VersionUse>,
) =>
  days.map((day) => {
    const at = store.days.indexOf(day)
    const known = versions.flatMap((version) => version.shares?.[at] ?? [])
    return known.length > 0
      ? Math.min(
          1,
          known.reduce((sum, share) => sum + share, 0),
        )
      : null
  })

const ofDevices = (days: ReadonlyArray<string>) => ({
  label: 'Share of active devices',
  days: days.map(dayName),
  say: (share: number) => shareText(share).toLowerCase(),
  most: 1,
})

const mostOf = (version: VersionUse) =>
  Math.max(0, ...(version.shares ?? []).map((share) => share ?? 0))

/**
 * How many devices have each version, day by day, in every store at once. A
 * version has one colour in all of them: first the newest that people have,
 * or the one the page is about, then the ones most have. The rest is one line.
 */
export function versionsDrawing(
  stores: ReadonlyArray<Use>,
  own?: VersionUse,
): Drawing | undefined {
  const nameOf = namesOf(stores)
  const all = stores.flatMap((store) =>
    store.versions
      .filter((version) => mostOf(version) >= SEEN)
      .map((version) => ({ store, version, name: nameOf(version) })),
  )
  if (all.length === 0) return undefined
  const days = daysOf(stores)
  const most = new Map<string, number>()
  for (const { name, version } of all) {
    most.set(name, Math.max(most.get(name) ?? 0, mostOf(version)))
  }
  const names = [...most.keys()].toSorted(newestFirst)
  const lead = own ? nameOf(own) : names[0]
  const shown = [
    ...names.filter((name) => name === lead),
    ...names
      .filter((name) => name !== lead)
      .toSorted((a, b) => (most.get(b) ?? 0) - (most.get(a) ?? 0)),
  ].slice(0, TONES.length)
  const lines = stores.flatMap((store) => {
    const here = all.filter((each) => each.store === store)
    const told = {
      on: stores.length > 1 ? phoneName(store) : undefined,
      dashed: stores.length > 1 && store.store === 'app_store',
    }
    const rest = here.filter(({ name }) => !shown.includes(name))
    return [
      ...here
        .filter(({ name }) => shown.includes(name))
        .map(({ name, version }) => ({
          ...told,
          of: name,
          points: pointsOf(days, store, [version]),
        })),
      ...(rest.length > 0
        ? [
            {
              ...told,
              of: REST,
              points: pointsOf(
                days,
                store,
                rest.map(({ version }) => version),
              ),
            },
          ]
        : []),
    ]
  })
  return {
    ...ofDevices(days),
    keys: [
      ...shown.map((name, at) => ({ name, tone: TONES[at] })),
      { name: REST, tone: undefined },
    ],
    lines,
  }
}

/**
 * The newest version of each channel, and every other version as one line. A
 * colour is a channel, on both kinds of phone. A version on several channels
 * is drawn for the widest. Nothing where no channel's version is counted.
 */
export function channelsDrawing(
  stores: ReadonlyArray<Use>,
  latest: ReadonlyArray<Latest>,
): Drawing | undefined {
  const days = daysOf(stores)
  const told = (store: Use) => ({
    on: stores.length > 1 ? phoneName(store) : undefined,
    dashed: stores.length > 1 && store.store === 'app_store',
  })
  const drawn = (store: Use, versions: ReadonlyArray<VersionUse>) => {
    const points = pointsOf(days, store, versions)
    return points.some((point) => point !== null) ? [points] : []
  }
  const newest = stores.flatMap((store) =>
    latest
      .filter((each) => each.store === store.store)
      .flatMap((each) => {
        const versions = countedOf(each, store.versions)
        return drawn(store, versions).map((points) => ({
          ...told(store),
          of: each.channels[0],
          version: versions[0].version_name,
          points,
        }))
      }),
  )
  if (newest.length === 0) return undefined
  const rest = stores.flatMap((store) =>
    drawn(
      store,
      store.versions.filter((version) => !latestOf(latest, store, version)),
    ).map((points) => ({ ...told(store), of: REST, points })),
  )
  return {
    ...ofDevices(days),
    keys: [...CHANNELS, { name: REST, tone: undefined }],
    lines: [...newest, ...rest],
  }
}

/** A scale from just under the lowest rate up to all of them. */
const FLOORS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5]

/** The devices without a crash, day by day, as Crashlytics counts them. */
export function crashFreeDrawing(
  stores: ReadonlyArray<StoreVersionUse>,
): Drawing | undefined {
  const measured = stores.flatMap((store) =>
    store.crashes?.crash_free_days.some((rate) => rate != null)
      ? [{ store, rates: store.crashes.crash_free_days }]
      : [],
  )
  if (measured.length === 0) return undefined
  const days = daysOf(measured.map(({ store }) => store))
  const label = 'Crash-free'
  const lost =
    1 - Math.min(...measured.flatMap(({ rates }) => rates.map((r) => r ?? 1)))
  return {
    label,
    days: days.map(dayName),
    keys: [{ name: label, tone: 1 }],
    lines: measured.map(({ store, rates }) => ({
      of: label,
      on: stores.length > 1 ? phoneName(store) : undefined,
      dashed: stores.length > 1 && store.store === 'app_store',
      points: days.map((day) => rates[store.days.indexOf(day)] ?? null),
    })),
    say: rateText,
    most: 1,
    least: 1 - (FLOORS.find((floor) => floor >= lost) ?? 1),
  }
}

/** The colours stay with their versions when only one store is looked at. */
export function versionsIn(
  drawing: Drawing | undefined,
  of: ReadonlyArray<Use>,
  store: ReleaseStore | undefined,
): Drawing | undefined {
  if (!drawing || !store) return drawing
  const alone = versionsDrawing(of.filter((each) => each.store === store))
  if (!alone) return undefined
  const tones = new Map(drawing.keys.map((key) => [key.name, key.tone]))
  const taken = new Set(alone.keys.flatMap(({ name }) => tones.get(name) ?? []))
  const free = TONES.filter((tone) => !taken.has(tone))
  return {
    ...alone,
    keys: alone.keys.map((key) =>
      key.name === REST
        ? key
        : { name: key.name, tone: tones.get(key.name) ?? free.shift() },
    ),
  }
}

/** What a store measured, drawn against its limit: a line for each app. */
export function vitalDrawing(
  apps: ReadonlyArray<StoreAppVitals>,
  kind: StoreVitalKind,
): Drawing | undefined {
  const measured = apps.flatMap((app) => {
    const vital = app.vitals.find((each) => each.kind === kind)
    return vital && vital.value != null ? [{ app, vital }] : []
  })
  const [first] = measured
  if (!first) return undefined
  const labels = [
    ...new Set(
      measured.flatMap(({ vital }) => vital.points.map(({ label }) => label)),
    ),
  ]
  const valueOn = (vital: StoreVital, label: string) =>
    vital.points.find((point) => point.label === label)?.value ?? null
  const title = measureName(kind)
  return {
    label: title,
    // Days are put in order; versions come in the store's own.
    days: labels.map(pointName),
    keys: measured.map(({ app }, at) => ({
      name: measured.length > 1 ? app.app_identifier : title,
      tone: TONES[at],
    })),
    lines: measured.map(({ app, vital }) => ({
      of: measured.length > 1 ? app.app_identifier : title,
      points: labels.map((label) => valueOn(vital, label)),
    })),
    say: (value) => sayMeasure(value, first.vital.unit),
    limit: first.vital.threshold || undefined,
  }
}

/** The one thing worth saying of a number: its limit, else what it was. */
function beside(reading: Reading): string | undefined {
  if (reading.over) return `over ${reading.limit}`
  if (reading.used !== undefined && reading.used >= NEAR) {
    return `${Math.floor(reading.used * 100)}% of limit`
  }
  if (reading.was) return `was ${reading.was}`
  return reading.before && `was ${reading.before.text}`
}

/**
 * The newest version everyone gets, and how many have it on each phone. Where
 * no channel is known it is the newest that people have at all.
 */
function newestVersion(
  stores: ReadonlyArray<StoreVersionUse>,
  latest: ReadonlyArray<Latest>,
) {
  const stable = latest.filter(({ channels }) => channels[0] === 'Stable')
  const isLead = (
    store: StoreVersionUse,
    version: VersionUse,
    share: number,
  ) =>
    stable.some((each) => each.store === store.store)
      ? latestOf(stable, store, version) !== undefined
      : share >= SEEN
  const live = stores.flatMap((store) =>
    store.versions.flatMap((version) => {
      const share = latestShare(version)?.share
      return share !== undefined && isLead(store, version, share)
        ? [{ store, name: version.version_name, share }]
        : []
    }),
  )
  const name = live.map((each) => each.name).toSorted(newestFirst)[0]
  if (name === undefined) return undefined
  const note = stores.flatMap((store) => {
    const share = live
      .filter((each) => each.store === store && each.name === name)
      .reduce((sum, each) => sum + each.share, 0)
    return share > 0 ? [`${shareText(share)} ${phoneName(store)}`] : []
  })
  return { name, note: joinMeta(...note) }
}

/** The worse of the two platforms' crash-free rates over the week. */
function crashFree(stores: ReadonlyArray<StoreVersionUse>) {
  const [worst] = stores
    .flatMap((store) => {
      const rate = store.crashes?.crash_free_users
      return rate == null ? [] : [{ store, rate }]
    })
    .toSorted((a, b) => a.rate - b.rate)
  return (
    worst && {
      value: rateText(worst.rate),
      note: joinMeta(
        stores.length > 1 && phoneName(worst.store),
        'Crashlytics',
      ),
    }
  )
}

export type HealthFigure = Figure & { id: Measure }

/** Every number there is, in the order it matters. */
export function healthFigures(
  apps: ReadonlyArray<StoreAppVitals>,
  counted: ReadonlyArray<StoreVersionUse>,
  latest: ReadonlyArray<Latest> = [],
): Array<HealthFigure> {
  const worst = new Map<
    StoreVitalKind,
    { app: StoreAppVitals; reading: Reading }
  >()
  for (const app of apps) {
    for (const reading of readings(app)) {
      const known = worst.get(reading.kind)
      if (!known || reading.value > known.reading.value) {
        worst.set(reading.kind, { app, reading })
      }
    }
  }
  const both = new Set([...apps, ...counted].map(({ store }) => store)).size > 1
  const newest = newestVersion(counted, latest)
  const free = crashFree(counted)
  return [
    ...(newest
      ? [
          {
            id: 'versions' as const,
            title: 'Adoption',
            value: newest.name,
            note: newest.note,
          },
        ]
      : []),
    ...(free
      ? [{ id: 'crash_free' as const, title: 'Crash-free', ...free }]
      : []),
    ...[...worst.values()].map(({ app, reading }) => ({
      id: reading.kind,
      title: reading.title,
      value: reading.text,
      // Beside Crashlytics' own, a store's number says whose it is.
      note:
        joinMeta(
          free ? storeName(app) : both && phoneName(app),
          beside(reading),
        ) || undefined,
      over: reading.over,
    })),
  ]
}

/** A release found in Play Console often has its code in its name already. */
const titleOf = (r: Release) =>
  r.version_name?.includes(String(r.version_code))
    ? r.version_name
    : versionLabel(r)

/** One version on one kind of phone. */
export interface VersionRow {
  id: string
  title: string
  phone: string
  /** Where it is the newest version: "Stable, Beta". */
  channel?: string
  /** How far it is let out there: "20%". */
  rollout?: string
  share: string | undefined
  devices: string | undefined
  /** Devices that have it, whether they open it or not. */
  installed: string | undefined
  crashFree: string | undefined
  anrs: string | undefined
  /** Few enough have it to be left out at first. */
  rare: boolean
}

/**
 * Every version of every store, newest first. Crashlytics counts them where
 * it is connected; else it is what Google Play says of its own.
 */
export function versionRows(
  apps: ReadonlyArray<StoreAppVitals>,
  counted: ReadonlyArray<StoreVersionUse>,
  latest: ReadonlyArray<Latest> = [],
): Array<VersionRow> {
  const stores = new Set([...counted, ...apps].map(({ store }) => store))
  const rows = [...stores].map((store): Array<VersionRow> => {
    const rated = versionLines(
      apps
        .filter((app) => app.store === store)
        .flatMap((app) => app.versions ?? []),
    )
    const phone = phoneName({ store })
    const installs = apps
      .filter((app) => app.store === store)
      .flatMap((app) => installsOf(app)?.versions ?? [])
    // Crashlytics that counted nothing hides no reports.
    const use = counted.find(
      (each) =>
        each.store === store &&
        (each.versions.length > 0 || installs.length === 0),
    )
    const installedOn = (code: string) =>
      installs
        .find((version) => String(version.version_code) === code)
        ?.devices.toLocaleString('en')
    if (!use) {
      /** On devices, and with too few people for Google to rate it. */
      const unrated = installs
        .filter((version) =>
          rated.every((line) => line.code !== version.version_code),
        )
        .map((version) => ({
          id: `${store} ${version.version_code}`,
          code: version.version_code,
          title: versionName(version),
          phone,
          share: undefined,
          devices: undefined,
          installed: version.devices.toLocaleString('en'),
          crashFree: undefined,
          anrs: undefined,
          rare: (version.shares.at(-1) ?? 0) < SEEN,
        }))
      const known = rated.map((line) => ({
        id: `${store} ${line.code}`,
        code: line.code,
        title: line.title,
        phone,
        share: line.people,
        devices: undefined,
        installed: installedOn(String(line.code)),
        crashFree:
          line.crashRate === undefined
            ? undefined
            : rateText(1 - line.crashRate),
        anrs: line.anrs,
        rare: !line.leads,
      }))
      return [...known, ...unrated].toSorted((a, b) => b.code - a.code)
    }
    const channelOf = (each: Latest | undefined) => ({
      channel: each?.channels.join(', '),
      rollout: each && rolloutText(each.release),
    })
    /** Out on a channel, and on no device that Crashlytics counts yet. */
    const uncounted = latest
      .filter(
        (each) =>
          each.store === store && countedOf(each, use.versions).length === 0,
      )
      .map((each) => ({
        id: `${store} ${each.release.id}`,
        title: titleOf(each.release),
        phone,
        ...channelOf(each),
        share: undefined,
        devices: undefined,
        installed: installedOn(String(each.release.version_code)),
        crashFree: undefined,
        anrs: undefined,
        rare: false,
      }))
    const rows = use.versions.map((version, at) => {
      const share = latestShare(version)?.share
      const newest = latestOf(latest, use, version)
      return {
        ...channelOf(newest),
        id: `${store} ${buildKey(version)}`,
        title: buildKey(version),
        phone,
        share: share === undefined ? undefined : shareText(share),
        devices: version.devices?.toLocaleString('en'),
        installed: installedOn(version.build),
        crashFree:
          version.crash_free == null ? undefined : rateText(version.crash_free),
        anrs: rated.find((line) => String(line.code) === version.build)?.anrs,
        rare: !newest && at > 0 && (share ?? 0) < SEEN,
      }
    })
    return uncounted.length > 0
      ? [...rows, ...uncounted].toSorted((a, b) =>
          newestFirst(a.title, b.title),
        )
      : rows
  })
  // One store is in its own order: it numbers what has no name here.
  return rows.length > 1
    ? rows.flat().toSorted((a, b) => newestFirst(a.title, b.title))
    : rows.flat()
}
