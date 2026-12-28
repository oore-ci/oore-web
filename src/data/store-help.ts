// Where a store key comes from: the pages and the command that make one, and
// what its file already says about it.
import * as v from 'valibot'

/** Makes the service account, turns on what Oore reads, and gives the file. */
export const GOOGLE_KEY = 'curl -fsSL https://oore.build/google-key | bash'
export const CLOUD_SHELL = 'https://shell.cloud.google.com/?show=terminal'
export const PLAY_USERS =
  'https://play.google.com/console/users-and-permissions'
export const APPLE_KEYS =
  'https://appstoreconnect.apple.com/access/integrations/api'

/** What Play Console calls the rights Oore needs, as it spells them. */
export const PLAY_RIGHTS =
  'Give it: View app information, Release apps to testing tracks, Release to production.'
export const APPLE_RIGHTS =
  'Give it App Manager access. The .p8 file downloads once.'

/** Apple names the file after the key: "AuthKey_2X9R4HXF34.p8". */
export const keyIdOf = (fileName: string): string | undefined =>
  /^AuthKey_([A-Z0-9]{8,})(?: ?\(\d+\))?\.p8$/i.exec(fileName)?.[1]

const Account = v.object({ client_email: v.string() })

/** The account a service account's file is for. */
export function emailOf(json: string): string | undefined {
  try {
    const read = v.safeParse(Account, JSON.parse(json))
    return read.success ? read.output.client_email : undefined
  } catch {
    return undefined
  }
}
