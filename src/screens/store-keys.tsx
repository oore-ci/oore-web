// The secrets every app shares, and what each app signs with.
import { useCredentials } from '../data/credential-actions'
import { isAccount } from '../data/credentials'
import { CredentialTable } from './credential-table'
import { useSecretSheet } from './secrets'

export default function StoreKeys() {
  const known = useCredentials(() => undefined)
  const adding = useSecretSheet(() => 'instance')
  return (
    <CredentialTable
      title="Signing and secrets"
      find="Search signing and secrets"
      nothing="No secrets yet"
      known={known}
      of={(key) => !isAccount(key)}
      action={{ verb: 'Add secret', icon: 'plus', onAct: adding.open }}
      Adding={adding.Sheet}
    />
  )
}
