import type { ExpiringSigning, SigningIdentity } from '@oore/client/models'

const DAY = 86_400

/** How close a certificate or profile is to expiring, or null when far off. */
export type ExpiryBand = 'expired' | 'week' | 'month'

export function expiryBand(
  expiresAt: number,
  nowSeconds: number,
): ExpiryBand | null {
  const left = expiresAt - nowSeconds
  if (left <= 0) return 'expired'
  if (left <= 7 * DAY) return 'week'
  if (left <= 30 * DAY) return 'month'
  return null
}

/** "certificate expired", "a profile expires in 5 days". */
export function expiryWords(
  what: string,
  expiresAt: number,
  nowSeconds: number,
): string {
  const left = Math.ceil((expiresAt - nowSeconds) / DAY)
  if (left <= 0) return `${what} expired`
  return `${what} expires in ${left === 1 ? '1 day' : `${left} days`}`
}

/** The day one certificate or profile ends. */
export interface SigningDate {
  key: string
  projectId: string
  /** The app by name, where the daemon said it. */
  appName?: string
  /** The identity in the app's library that holds it, or the pipeline. */
  identityName: string
  /** Set when a pipeline holds it. */
  pipelineId?: string
  /** "Distribution certificate" or "Profile for com.example.app". */
  what: string
  expiresAt: number
}

export interface SigningExpiry extends SigningDate {
  band: ExpiryBand
}

const CERTIFICATE = 'Distribution certificate'
const profileFor = (bundleId: string) => `Profile for ${bundleId}`

/** Every date in these signing identities. */
export const datesOf = (
  identities: ReadonlyArray<SigningIdentity>,
): Array<SigningDate> =>
  identities.flatMap((identity) => {
    const shared = {
      projectId: identity.project_id,
      identityName: identity.name,
    }
    return [
      ...(identity.expires_at
        ? [
            {
              ...shared,
              key: `${identity.id}:certificate`,
              what: CERTIFICATE,
              expiresAt: identity.expires_at,
            },
          ]
        : []),
      ...(identity.profiles ?? []).flatMap((profile) =>
        profile.expires_at
          ? [
              {
                ...shared,
                key: `${identity.id}:profile:${profile.bundle_id}`,
                what: profileFor(profile.bundle_id),
                expiresAt: profile.expires_at,
              },
            ]
          : [],
      ),
    ]
  })

/** The same from a daemon that looks through every app itself. */
export const datesFrom = (
  signing: ReadonlyArray<ExpiringSigning>,
): Array<SigningDate> =>
  signing.map((file) => ({
    key: file.key,
    projectId: file.project_id,
    appName: file.project_name,
    identityName: file.name,
    pipelineId: file.pipeline_id ?? undefined,
    what:
      file.kind === 'profile' ? profileFor(file.bundle_id ?? '?') : CERTIFICATE,
    expiresAt: file.expires_at,
  }))

/** What ends within 30 days or already has, soonest first. */
export const expiringOf = (
  dates: ReadonlyArray<SigningDate>,
  nowSeconds: number,
): Array<SigningExpiry> =>
  dates
    .flatMap((date) => {
      const band = expiryBand(date.expiresAt, nowSeconds)
      return band ? [{ ...date, band }] : []
    })
    .toSorted((a, b) => a.expiresAt - b.expiresAt)

export const signingExpiries = (
  identities: ReadonlyArray<SigningIdentity>,
  nowSeconds: number,
): Array<SigningExpiry> => expiringOf(datesOf(identities), nowSeconds)
