// The accounts Oore signs in to the stores with.
import { useCredentials } from '../data/credential-actions'
import { isAccount } from '../data/credentials'
import { useAccountSheet } from './accounts'
import { CredentialTable } from './credential-table'

export default function StoreAccounts() {
  const known = useCredentials(() => undefined)
  const adding = useAccountSheet(known)
  return (
    <CredentialTable
      title="Store accounts"
      find="Search store accounts"
      nothing="No store accounts yet"
      known={known}
      of={isAccount}
      action={{ verb: 'Add account', icon: 'plus', onAct: adding.open }}
      Adding={adding.Sheet}
    />
  )
}
