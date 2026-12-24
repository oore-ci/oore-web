// Where somebody else signs in to this Oore.
import { isLoopback } from './opening'

/** The sign-in page, or nothing where nobody else could open it. */
export function signInAddress(at: URL | Location = location) {
  return isLoopback(at.hostname) ? undefined : `${at.origin}/login`
}
