// Builds on their way to people: who a send reached, how long a link lasts,
// and what a tester's phone says about itself.
import type {
  ArtifactDownloadTokenSummary,
  ArtifactInstall,
  BuildFeedback,
  BuildShare,
  LatestInstallLink,
} from '@oore/client/models'
import type { StateName } from '../kit'
import { DAY, HOUR, ago } from './time'
import { platformName } from './pipelines'
import { joinMeta } from './words'

const people = (n: number) => (n === 1 ? '1 person' : `${n} people`)

export interface ShareRow {
  id: string
  title: string
  /** "2 of 3 installed", and who cannot open it. */
  meta: string
  state: StateName
  at: number
}

export function shareRow(share: BuildShare): ShareRow {
  const all = share.recipients.length
  const has = share.recipients.filter((one) => one.installed_at).length
  const shut = share.recipients.filter((one) => one.no_access).length
  return {
    id: share.id,
    title: share.group_name,
    meta: [
      has > 0 ? `${has} of ${all} installed` : `Sent to ${people(all)}`,
      shut > 0 && `${people(shut)} cannot open this app`,
    ]
      .filter(Boolean)
      .join(', '),
    state: shut > 0 ? 'need' : has === all && all > 0 ? 'ok' : 'none',
    at: share.sent_at,
  }
}

/** Every group that has a build on one line, or nothing before the first. */
export function testersRow(
  shares: ReadonlyArray<BuildShare>,
  installs: string | undefined,
): { state: StateName; meta: string; sent: boolean } | undefined {
  if (shares.length === 0 && !installs) return undefined
  const rows = shares.map(shareRow)
  const groups = rows.map((row) => `${row.title}: ${lower(row.meta)}`)
  return {
    state: rows.some((row) => row.state === 'need')
      ? 'need'
      : rows.length > 0 && rows.every((row) => row.state === 'ok')
        ? 'ok'
        : 'none',
    meta: joinMeta(...groups, installs),
    sent: rows.length > 0,
  }
}

const lower = (text: string) => `${text[0].toLowerCase()}${text.slice(1)}`

/** "3 installs, last 40m ago". Nothing before the first one. */
export function installsLine(
  installs: ReadonlyArray<ArtifactInstall>,
  now: number,
): string | undefined {
  if (installs.length === 0) return undefined
  const last = Math.max(...installs.map((each) => each.installed_at))
  const count =
    installs.length === 1 ? '1 install' : `${installs.length} installs`
  return `${count}, last ${ago(now - last)}`
}

export const LASTS = [
  { id: String(HOUR), title: '1 hour' },
  { id: String(DAY), title: '1 day' },
  { id: String(7 * DAY), title: '7 days' },
]
export const USUAL_LAST = String(DAY)

const left = (seconds: number) =>
  seconds >= DAY
    ? `${Math.round(seconds / DAY)}d left`
    : seconds >= HOUR
      ? `${Math.round(seconds / HOUR)}h left`
      : `${Math.max(1, Math.round(seconds / 60))}m left`

/** The links that still open, with how long they do. */
export function openLinks(
  links: ReadonlyArray<ArtifactDownloadTokenSummary>,
  now: number,
) {
  return links
    .filter(
      (link) =>
        !link.is_expired &&
        !link.is_revoked &&
        link.expires_at > now &&
        !(link.single_use && link.is_used),
    )
    .map((link) => ({
      id: link.id,
      title: `${link.prefix}…`,
      meta: [
        left(link.expires_at - now),
        link.single_use ? 'works once' : undefined,
        link.is_used ? 'opened' : 'not opened yet',
      ]
        .filter(Boolean)
        .join(', '),
    }))
}

export function latestLinkRow(link: LatestInstallLink, now: number) {
  return {
    title: `${platformName(link.platform)}, ${link.branch || 'any branch'}`,
    meta:
      link.use_count === 0
        ? 'Not opened yet'
        : [
            `Opened ${link.use_count === 1 ? 'once' : `${link.use_count} times`}`,
            link.last_used_at && `last ${ago(now - link.last_used_at)}`,
          ]
            .filter(Boolean)
            .join(', '),
  }
}

/** What a browser gives away about the phone it is on, to be corrected. */
export function phoneOf(userAgent: string) {
  const ios = /(iPhone|iPad).*? OS (\d+)[._](\d+)/.exec(userAgent)
  if (ios) return { device: ios[1], os: `iOS ${ios[2]}.${ios[3]}` }
  const android = /Android (\d+)[^;)]*(?:; ([^;)]+))?/.exec(userAgent)
  if (!android) return { device: '', os: '' }
  // Newer browsers say "K" for every phone.
  const model = android[2]?.replace(/ Build\/.*/, '').trim() ?? ''
  return {
    device: model.length > 1 ? model : '',
    os: `Android ${android[1]}`,
  }
}

/** "Pixel 7a, Android 15, 2.4.0+141". */
export function noteAbout(note: BuildFeedback): string {
  return [note.device, note.os_version, note.app_version]
    .filter(Boolean)
    .join(', ')
}

/** The daemon takes pictures up to this. */
export const MOST_PICTURE = 5 * 1024 * 1024
