// What a refusal from the daemon means, and asking an older daemon the way it
// understands.
import { isOoreApiError } from '@oore/client/client'

const NOT_FOUND = 404

/** The daemon answered and said no, which asking again does not change. */
export function isRefused(cause: unknown): boolean {
  return isOoreApiError(cause) && cause.status >= 400 && cause.status < 500
}

/** There is no such thing there, or no such address. */
export function isMissing(cause: unknown): boolean {
  return isOoreApiError(cause) && cause.status === NOT_FOUND
}

/**
 * One question where the daemon has it, else the old way. When it did not say
 * what it has, it is asked, and "no such address" means that it has not.
 */
export async function askEither<Answer>(
  has: boolean | undefined,
  one: () => Promise<Answer>,
  older: () => Promise<Answer>,
): Promise<Answer> {
  if (has === false) return older()
  try {
    return await one()
  } catch (cause) {
    if (has || !isMissing(cause)) throw cause
    return older()
  }
}
