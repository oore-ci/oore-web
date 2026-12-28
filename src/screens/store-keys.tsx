// The secrets every app shares, and what each app signs with.
import { useCredentials } from '../data/credential-actions'
import { isAccount } from '../data/credentials'
import { links } from '../data/links'
import { KeysPage } from './keys-in-apps'
import { Secrets } from './secrets'

export default function StoreKeys() {
  const known = useCredentials(() => undefined)
  return (
    <KeysPage
      title="Signing and secrets"
      known={known}
      of={(key) => !isAccount(key)}
      open={links.appCredentials}
      shared={() => <Secrets scope="instance" known={known} />}
    />
  )
}
