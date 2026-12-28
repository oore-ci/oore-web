// The accounts Oore signs in to the stores with.
import { useCredentials } from '../data/credential-actions'
import { isAccount } from '../data/credentials'
import { links } from '../data/links'
import { Accounts } from './accounts'
import { KeysPage } from './keys-in-apps'

export default function StoreAccounts() {
  const known = useCredentials(() => undefined)
  return (
    <KeysPage
      title="Store accounts"
      known={known}
      of={isAccount}
      open={links.appStores}
      shared={() => <Accounts known={known} />}
    />
  )
}
