// How a credential of the organization shows inside an app: marked as such,
// and leading the people who may change it to where it is kept.
import type { Credential } from '@oore/client/models'
import { isShared } from '../data/credentials'
import { links } from '../data/links'
import { seesEveryApp } from '../data/permissions'
import { session } from '../data/session'
import type { StateName } from '../kit'

export function sharedRow(credential: Credential, inApp: boolean) {
  if (!inApp || !isShared(credential)) return undefined
  const badge = { is: 'none', text: 'Organization' } satisfies {
    is: StateName
    text: string
  }
  return {
    badge,
    href: seesEveryApp(session().role) ? links.secrets() : undefined,
  }
}
