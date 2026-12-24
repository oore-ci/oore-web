// What a page that could not be shown is called, and what it says. The
// browser's own words, such as "Failed to fetch", never reach a person.
import type { UserRole } from '@oore/client/models'
import { isHere, placesFor, settingsFor } from './places'

const FORBIDDEN = 403
const NOT_FOUND = 404

/** A person who may not see a page is told so before it is asked for. */
export const NOT_YOURS = 'This page is for people who run Oore'
const NOT_LOADED = 'This page did not load'

/** How Chromium, Firefox and Safari say that a script did not come. */
const NO_CODE = /dynamically imported|importing a module|preload css/i

export interface Failure {
  title: string
  /** Absent where the title says it all. */
  says: string | undefined
  /** The daemon answered and said no; asking again changes nothing. */
  refused: boolean
  /** The page's own code is what is missing. */
  code: boolean
}

/** What the page would be called: "Releases", or "Release" for one. */
function nameOf(path: string, role: UserRole | undefined): string {
  // The owner's list has every page, also one this person may not open.
  const place = [
    ...placesFor(role),
    ...placesFor('owner'),
    ...settingsFor('owner'),
  ].find((each) => isHere(path, each.href))
  if (!place) return 'Not loaded'
  return place.href === path ? place.title : place.title.replace(/s$/, '')
}

export function failure(
  message: string,
  status: number | undefined,
  path: string,
  role: UserRole | undefined,
): Failure {
  const refused = status !== undefined && status >= 400 && status < 500
  const said =
    status === FORBIDDEN
      ? NOT_YOURS
      : refused && message
        ? // The daemon calls an app a project.
          message.replace(/^Project\b/, 'App')
        : NOT_LOADED
  // What is not there is the title: there is nothing more to say.
  const gone = status === NOT_FOUND
  return {
    title: gone ? (message ? said : 'Page not found') : nameOf(path, role),
    says: gone ? undefined : said,
    refused,
    code: status === undefined && NO_CODE.test(message),
  }
}
