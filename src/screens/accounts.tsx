// The accounts Oore signs in to the stores with, Google service accounts and
// App Store keys: adding one every app may use.
import { useCredentialActions, type Known } from '../data/credential-actions'
import {
  freeSecret,
  keyError,
  newKey,
  STORES,
  type KeyEdit,
} from '../data/store-keys'
import { Field, Sheet, useOverlays } from '../kit'
import { AccountFields } from './account-fields'
import { useAskedToAdd, useSheetDraft } from './screen-helpers'

/** Adding a store account, for a button and `?add=key`. */
export function useAccountSheet(known: Known) {
  const overlays = useOverlays()
  const { save: adding } = useCredentialActions()
  const sheet = useSheetDraft<KeyEdit>(adding)
  const edit = sheet.draft
  const apple = () => edit()?.store !== 'google_play'
  const open = () => sheet.open(newKey('app_store'))
  useAskedToAdd(open, 'key')

  const pickStore = (store: string) =>
    sheet.patch({
      store,
      files: [],
      name: store === 'google_play' ? freeSecret(known.all()) : '',
    })
  const save = async () => {
    const now = edit()
    if (!now) return
    if (sheet.stopped(keyError(now, now.files.length))) return
    await sheet.submit(
      () => adding.mutate({ edit: now, scope: 'instance' }),
      () => overlays.notify(`${now.name.trim()} saved`),
    )
  }
  return {
    open,
    Sheet: () => (
      <Sheet
        open={sheet.isOpen()}
        title="Add store account"
        verb="Save"
        pending={adding.isPending}
        error={sheet.error(adding, 'Could not save the account')}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Field
          kind="select"
          label="Store"
          value={edit()?.store ?? 'app_store'}
          options={STORES}
          onChange={pickStore}
        />
        <Field
          kind={apple() ? 'text' : 'code'}
          label="Name"
          value={edit()?.name ?? ''}
          error={sheet.wrong('name')}
          onChange={sheet.field('name')}
        />
        <AccountFields
          apple={apple()}
          typed={edit()}
          wrong={sheet.wrong}
          onType={sheet.patch}
        />
      </Sheet>
    ),
  }
}
