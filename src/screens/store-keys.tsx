// What the organization shares with every app: secrets, and the accounts Oore
// signs in to the stores with.
import { useCredentials } from '../data/credential-actions'
import { Page } from '../kit'
import { Accounts } from './accounts'
import { Secrets } from './secrets'

export default function StoreKeys() {
  const known = useCredentials(() => undefined)
  return (
    <Page title="Secrets and credentials">
      <Accounts scope="instance" known={known} />
      <Secrets scope="instance" known={known} />
    </Page>
  )
}
