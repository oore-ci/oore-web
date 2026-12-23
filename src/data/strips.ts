// Builds as marks in a Strip: a pipeline's last runs, one mark a build, and
// a day of an Oore, one mark a half hour.
import type { Build, BuildInsightsDay } from '@oore/client/models'
import type { Mark } from '../kit'
// The file itself, not the kit's index: this module also runs in tests.
import { took } from '../kit/took'
import { buildState, isGoing } from './builds'
import { links } from './links'
import { ranFor } from './pace'
import { ago, clockTime, dayName, span } from './time'

/** The runs one pipeline's strip shows. */
export const RUNS = 30
const SECOND = 1000
const HALF = 0.5

export const SLOT = 30 * 60
export const SLOTS = 48

function runMark(build: Build, longest: number, now: number): Mark {
  const href = links.build(build.id)
  const name = `#${build.build_number}`
  if (isGoing(build)) {
    const running = build.started_at
    return {
      is: 'run',
      size: running ? (now - running) / longest : 0,
      title: running
        ? `${name} running for ${span(now - running)}`
        : `${name} queued`,
      href,
    }
  }
  const ran = ranFor(build)
  const when = ago(now - (build.finished_at ?? build.updated_at))
  const size = (ran ?? 0) / longest
  const lasted = ran === undefined ? '' : took(ran * SECOND)
  switch (buildState(build.status)) {
    case 'ok':
      return {
        is: 'ok',
        size,
        title: `${name} succeeded${lasted && ` in ${lasted}`} · ${when}`,
        href,
      }
    case 'bad':
      return {
        is: 'bad',
        size,
        title: `${name} failed${lasted && ` after ${lasted}`} · ${when}`,
        href,
      }
    default:
      return {
        is: 'skip',
        size: size * HALF,
        title: `${name} canceled · ${when}`,
        href,
      }
  }
}

/** The last runs among `builds`, oldest first. `builds` is newest first. */
export function runMarks(
  builds: ReadonlyArray<Build>,
  now: number,
  most = RUNS,
) {
  const shown = builds.slice(0, most).toReversed()
  const longest = Math.max(
    1,
    ...shown.map(
      (build) =>
        ranFor(build) ??
        (isGoing(build) && build.started_at ? now - build.started_at : 0),
    ),
  )
  return shown.map((build) => runMark(build, longest, now))
}

const counted = (count: number, one: string) =>
  `${count} ${count === 1 ? one : `${one}s`}`

/** "Last 30 builds, 2 failed": the strip in a sentence. */
export function runsLine(builds: ReadonlyArray<Build>, most = RUNS): string {
  const shown = builds.slice(0, most)
  const failed = shown.filter(
    (build) => buildState(build.status) === 'bad',
  ).length
  const last = shown.length === 1 ? 'Last build' : `Last ${shown.length} builds`
  return failed ? `${last}, ${failed} failed` : last
}

/** Builds by what they belong to, in the order they came. */
function split(
  builds: ReadonlyArray<Build>,
  owner: (build: Build) => string,
): Map<string, Array<Build>> {
  const found = new Map<string, Array<Build>>()
  for (const build of builds) {
    const known = found.get(owner(build))
    if (known) known.push(build)
    else found.set(owner(build), [build])
  }
  return found
}

export const byPipeline = (builds: ReadonlyArray<Build>) =>
  split(builds, (build) => build.pipeline_id)

export const byApp = (builds: ReadonlyArray<Build>) =>
  split(builds, (build) => build.project_id)

/** When the day strip begins: 48 half hours, the last one still going. */
export function dayStart(now: number): number {
  return (Math.floor(now / SLOT) + 1 - SLOTS) * SLOT
}

/** The last 24 hours, a mark for each half hour. */
export function dayMarks(
  builds: ReadonlyArray<Build>,
  now: number,
): Array<Mark> {
  const start = dayStart(now)
  const slots = Array.from({ length: SLOTS }, (): Array<Build> => [])
  for (const build of builds) {
    slots[Math.floor((build.created_at - start) / SLOT)]?.push(build)
  }
  const busiest = Math.max(1, ...slots.map((slot) => slot.length))
  return slots.map((slot, index) => {
    const from = start + index * SLOT
    const to = from + SLOT
    const window = `${clockTime(from)} to ${clockTime(to)}`
    if (slot.length === 0) {
      return { is: 'none', size: 0, title: `${window} · no builds` }
    }
    const failed = slot.filter(
      (build) => buildState(build.status) === 'bad',
    ).length
    const said = failed
      ? `${counted(slot.length, 'build')}, ${failed} failed`
      : counted(slot.length, 'build')
    return {
      is: 'ok',
      size: slot.length / busiest,
      bad: failed / slot.length,
      title: `${window} · ${said}`,
      href: links.buildsBetween(from, to),
    }
  })
}

const DAY = 24 * 60 * 60

const ended = (day: BuildInsightsDay) => day.succeeded + day.failed + day.other

/** The most builds that ended in one day. */
export function busiestDay(days: ReadonlyArray<BuildInsightsDay>): number {
  return Math.max(1, ...days.map(ended))
}

/** A period, a mark for each day of it. */
export function periodMarks(
  days: ReadonlyArray<BuildInsightsDay>,
  top = busiestDay(days),
): Array<Mark> {
  return days.map((day) => {
    const all = ended(day)
    const date = dayName(day.day_start)
    if (all === 0) return { is: 'none', size: 0, title: `${date} · no builds` }
    const said = [
      counted(all, 'build'),
      day.failed > 0 && `${day.failed} failed`,
      day.other > 0 && `${day.other} canceled`,
    ].filter(Boolean)
    return {
      is: 'ok',
      size: all / top,
      bad: day.failed / all,
      off: day.other / all,
      title: `${date} · ${said.join(', ')}`,
      href: links.buildsBetween(day.day_start, day.day_start + DAY),
    }
  })
}

/** "31 builds · 2 failed". */
export function ranLine(builds: ReadonlyArray<Build>): string {
  if (builds.length === 0) return 'No builds'
  const failed = builds.filter(
    (build) => buildState(build.status) === 'bad',
  ).length
  const line = counted(builds.length, 'build')
  return failed ? `${line} · ${failed} failed` : line
}

/** What the day's strip adds up to. */
export function dayLine(builds: ReadonlyArray<Build>, now: number): string {
  const start = dayStart(now)
  return ranLine(builds.filter((build) => build.created_at >= start))
}
