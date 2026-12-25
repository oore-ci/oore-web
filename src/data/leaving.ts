// Leaving Oore for an address a backend answered with. A `javascript:`
// address would run as this page, where the sign-in is kept.

/** `target`, when it is a whole http or https address. */
export function webAddress(
  target: string | null | undefined,
): string | undefined {
  if (!target || !URL.canParse(target)) return undefined
  return ['http:', 'https:'].includes(new URL(target).protocol)
    ? target
    : undefined
}

export const NOT_WEB = 'Oore gave an address that is not a web page'

/** Sends the browser to `target`; throws when that is not a web address. */
export function leaveFor(target: string): void {
  // Demo mode answers with a place on the page itself.
  const { href } = new URL(target, location.href)
  if (!webAddress(href)) throw new Error(NOT_WEB)
  location.assign(href)
}
