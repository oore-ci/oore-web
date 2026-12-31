// Connecting an app to a store: which account it uses, or a new one typed in
// the same place. A sheet about something else can hold it too.
import type {
  ReleaseStore,
  UpdateProjectAppStoreConnectionRequest,
  UpdateProjectGooglePlayConnectionRequest,
} from '@oore/client/models'
import { Show } from 'solid-js'
import type { useAppActions } from '../data/app-actions'
import {
  useCredentialActions,
  useCredentials,
} from '../data/credential-actions'
import {
  appleChoices,
  EVERYONE,
  googleChoices,
  likely,
  NEW,
} from '../data/credentials'
import { bucketChange } from '../data/store-installs'
import { freeSecret, keyError, type KeyEdit } from '../data/store-keys'
import { Field } from '../kit'
import { AccountFields, WhoField } from './account-fields'

type Actions = ReturnType<typeof useAppActions>

export interface ConnectEdit {
  store: ReleaseStore
  /** The key or the account, `NEW`, or '' until someone picks another. */
  picked: string
  appId: string
  /** The bucket with Google's reports, once someone typed in its field. */
  bucket?: string
  /** What was saved when this was opened. */
  savedBucket?: string
  /** What is typed for a new one. */
  who: string
  keyId: string
  issuerId: string
  files: Array<File>
}

export const newConnect = (
  store: ReleaseStore,
  appId = '',
  savedBucket?: string,
): ConnectEdit => ({
  store,
  picked: '',
  appId,
  savedBucket,
  who: 'app',
  keyId: '',
  issuerId: '',
  files: [],
})

/** What a store connection is saved as, and what the store is asked with. */
type Saved =
  | UpdateProjectAppStoreConnectionRequest
  | UpdateProjectGooglePlayConnectionRequest

export const playConnection = (
  packageName: string | null | undefined,
  id: string,
  /** Left out, the saved one stays. */
  bucket?: string,
): UpdateProjectGooglePlayConnectionRequest => ({
  credential_id: id,
  package_name: packageName?.trim() || null,
  // Not sent when undefined: a daemon from before it refuses the field.
  reports_bucket: bucket,
})

export function useStoreConnect(given: {
  app: () => { id: string; name: string }
  actions: Actions
  draft: () => ConnectEdit | undefined
  /** The account in use for the store of the draft. */
  used?: () => { id: string | undefined; name: string }
}) {
  const known = useCredentials(() => given.app().id)
  const accounts = useCredentialActions()
  const apple = () => given.draft()?.store !== 'google_play'
  const choices = () =>
    apple()
      ? appleChoices(known.all())
      : googleChoices(known.all(), given.used?.())
  /** What is connected, else the first that fits, else a new one. */
  const picked = () =>
    given.draft()?.picked || given.used?.().id || likely(choices())
  /** A new key or account, as the organization's page would add it. */
  const typed = (draft: ConnectEdit): KeyEdit => ({
    ...draft,
    name:
      draft.store === 'google_play'
        ? freeSecret(known.all())
        : `${given.app().name} ${draft.keyId.trim()}`,
  })
  /** What stands in the way of saving, said at its own field. */
  const wrong = () => {
    const draft = given.draft()
    if (!draft || picked() !== NEW) return undefined
    const found = keyError(typed(draft), draft.files.length)
    // It is named here, so the name is never what is wrong.
    return found && found[0] !== 'name'
      ? ([found[0], found[1]] as const)
      : undefined
  }
  const sentFor = (draft: ConnectEdit, id: string): Saved =>
    draft.store === 'google_play'
      ? playConnection(draft.appId, id, bucketChange(draft))
      : {
          app_store_connect_key_id: id,
          bundle_id: draft.appId.trim() || null,
        }
  const { setAppStore, setPlay, checkAppStore, checkPlay } = given.actions
  /** `onStored` hears the ID, so a second try starts from what is stored. */
  const save = async (onStored: (id: string) => void): Promise<Saved> => {
    const draft = given.draft()
    if (!draft) throw new Error('No store is being connected')
    let id = picked()
    if (id === NEW) {
      id = await accounts.save.mutate({
        edit: typed(draft),
        scope:
          draft.who === EVERYONE ? 'instance' : { projectId: given.app().id },
      })
    }
    onStored(id)
    const sent = sentFor(draft, id)
    await ('app_store_connect_key_id' in sent
      ? setAppStore.mutate(sent)
      : setPlay.mutate(sent))
    return sent
  }
  const parts = [accounts.save, setAppStore, setPlay]
  return {
    known,
    accounts,
    apple,
    choices,
    picked,
    wrong,
    save,
    /** Asks the store whether it takes the account. */
    ask: (saved: Saved) =>
      'app_store_connect_key_id' in saved
        ? checkAppStore.mutate(saved)
        : checkPlay.mutate(saved),
    parts,
    saving: () => parts.some((part) => part.isPending),
    failed: () => parts.find((part) => part.isError),
  }
}

export function ConnectFields(props: {
  connect: ReturnType<typeof useStoreConnect>
  draft: ConnectEdit | undefined
  wrong: (key: 'keyId' | 'issuerId' | 'files') => string | undefined
  onType: (part: Partial<ConnectEdit>) => void
  /** The file says which app it is, so nobody has to. */
  named?: boolean
}) {
  const apple = () => props.connect.apple()
  return (
    <>
      <Field
        kind="select"
        label={apple() ? 'Key' : 'Service account'}
        value={props.connect.picked()}
        options={props.connect.choices()}
        onChange={(picked) => props.onType({ picked })}
      />
      <Show when={props.connect.picked() === NEW}>
        <AccountFields
          apple={apple()}
          play={!apple()}
          typed={props.draft}
          wrong={props.wrong}
          onType={props.onType}
        />
        <WhoField
          value={props.draft?.who}
          onChange={(who) => props.onType({ who })}
        />
      </Show>
      <Show when={!props.named}>
        <Field
          kind="code"
          label={apple() ? 'Bundle ID' : 'Package'}
          value={props.draft?.appId ?? ''}
          placeholder="com.example.app"
          onChange={(appId) => props.onType({ appId })}
        />
        <Show when={!apple()}>
          <Field
            kind="code"
            label="Reports bucket, for installed devices"
            value={props.draft?.bucket ?? props.draft?.savedBucket ?? ''}
            placeholder="gs://pubsite_prod_rev_0123456789"
            onChange={(bucket) => props.onType({ bucket })}
          />
        </Show>
      </Show>
    </>
  )
}
