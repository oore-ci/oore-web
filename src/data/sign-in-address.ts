// Where somebody else signs in to this Oore.
const LOOPBACK = /^(localhost|.*\.localhost|127(\.\d+){3}|\[::1\]|0\.0\.0\.0)$/

/** Whether only the machine this page is open on can reach `hostname`. */
export function onlyHere(hostname: string): boolean {
  return LOOPBACK.test(hostname)
}

/** The sign-in page, or nothing where nobody else could open it. */
export function signInAddress(at: URL | Location = location) {
  return onlyHere(at.hostname) ? undefined : `${at.origin}/login`
}
