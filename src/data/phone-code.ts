// A code on a screen that a phone opens, and what a phone asks once Install
// was pressed on it. How a file installs is in `installs.ts`.
import type { Device } from './installs'
import { isLoopback } from './opening'

/**
 * Whether a phone can open this address from a screen. "localhost" means the
 * phone itself there, so a code of it would only fail. That is asked on a
 * page opened at such an address alone: elsewhere every code stands.
 */
export function phonesOpen(address: string, pageHost: string): boolean {
  if (!isLoopback(pageHost)) return true
  return URL.canParse(address) && !isLoopback(new URL(address).hostname)
}

/** Said in place of a code no phone can open. */
export const NO_PHONES = 'Phones cannot open localhost'

/**
 * What comes after Install, in the words the phone itself uses: the browser
 * shows nothing more once the phone has taken over.
 */
export function afterInstall(device: Device): string | undefined {
  switch (device) {
    case 'iphone':
    case 'webview':
      return 'Press Install when asked. It lands on your Home Screen.'
    case 'android':
      return 'Open it once downloaded. Allow installs if Android asks.'
    case 'other':
      return undefined
  }
}
