// What is about to expire in every app's signing. A newer daemon answers that
// in one question; an older one is asked app by app.
import type { OoreClient } from '@oore/client/client'
import {
  listExpiringSigning,
  listSigningIdentities,
} from '@oore/client/operations'
import { askEither, isRefused } from './either'
import { inLanes } from './lanes'
import { datesFrom, datesOf, type SigningDate } from './signing-expiry'

/** As far ahead as anybody is reminded. */
const DAYS = 30

export interface EverySigning {
  dates: Array<SigningDate>
  /** Some app did not answer, so there may be more. */
  partial: boolean
}

/**
 * One app's files, or `null` when it did not answer. What the daemon refuses
 * is not this person's to be reminded of.
 */
async function signingOf(
  api: OoreClient,
  projectId: string,
  signal?: AbortSignal,
) {
  try {
    const answer = await listSigningIdentities({
      client: api,
      path: { project_id: projectId },
      signal,
    })
    return datesOf(answer.identities)
  } catch (cause) {
    if (signal?.aborted) throw signal.reason
    return isRefused(cause) ? [] : null
  }
}

export function readEverySigning(
  api: OoreClient,
  /** Whether the daemon has the one question; `undefined` when unknown. */
  has: boolean | undefined,
  everyApp: () => Promise<ReadonlyArray<{ id: string }>>,
  signal?: AbortSignal,
): Promise<EverySigning> {
  return askEither(
    has,
    async () => {
      const { signing } = await listExpiringSigning({
        client: api,
        query: { days: DAYS },
        signal,
      })
      return { dates: datesFrom(signing), partial: false }
    },
    async () => {
      const found = await inLanes(await everyApp(), ({ id }) =>
        signingOf(api, id, signal),
      )
      return {
        dates: found.flatMap((dates) => dates ?? []),
        partial: found.includes(null),
      }
    },
  )
}
