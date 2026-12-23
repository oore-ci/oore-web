// Secrets every app can read, and the keys Oore signs in to the stores with.
import type { AppStoreConnectKeySummary } from '@oore/client/models'
import {
  listAppStoreConnectKeysOptions,
  listInstanceSecretsOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { useStoreKeyActions } from '../data/store-key-actions'
import {
  editKey,
  inUse,
  keyError,
  keyLine,
  newKey,
  PLAY_SECRET,
  STORES,
  type KeyEdit,
} from '../data/store-keys'
import { ago, nowSeconds } from '../data/time'
import { Field, Menu, Page, Row, Section, Sheet, useOverlays } from '../kit'
import { useActionRunner, useAskedToAdd, useSheetDraft } from './screen-helpers'
import { Secrets } from './secrets'

export default function StoreKeys() {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const actions = useStoreKeyActions()
  const listed = useQuery(() =>
    scoped(listAppStoreConnectKeysOptions({ client: client() })),
  )
  const secrets = useQuery(() =>
    optional(listInstanceSecretsOptions({ client: client() })),
  )
  const play = () =>
    answer(secrets)?.secrets.find((secret) => secret.name === PLAY_SECRET)
  const sheet = useSheetDraft<KeyEdit>(actions.save)
  const edit = sheet.draft
  useAskedToAdd(() => sheet.open(newKey('app_store')), 'key')
  /** Google Play holds one key, so a second one is not offered. */
  const stores = () =>
    play() ? STORES.filter((store) => store.id !== 'google_play') : STORES
  const apple = () => edit()?.store !== 'google_play'
  const replacing = () => !apple() && play() !== undefined

  const sheetTitle = () => {
    if (replacing()) return 'Replace service account'
    return edit()?.id ? 'Edit key' : 'Add key'
  }

  const save = async () => {
    const now = edit()
    if (!now) return
    if (sheet.stopped(keyError(now, now.files.length))) return
    await sheet.submit(
      () =>
        actions.save.mutate({ edit: now, playStored: play() !== undefined }),
      () =>
        overlays.notify(
          `${now.store === 'google_play' ? 'Service account' : now.name.trim()} saved`,
        ),
    )
  }
  const remove = async (key: AppStoreConnectKeySummary) => {
    const used = inUse(key)
    if (used) {
      overlays.notify(used)
      return
    }
    await runner.confirmAndRun(
      {
        title: `Delete ${key.name}?`,
        consequence: 'No pipeline signs with it.',
        verb: 'Delete key',
        danger: true,
      },
      () => actions.remove.mutate(key.id),
      {
        done: `${key.name} is deleted`,
        failed: `Could not delete ${key.name}`,
      },
    )
  }

  const removePlay = () =>
    runner.confirmAndRun(
      {
        title: 'Delete the Google Play account?',
        consequence: 'Apps that publish to Google Play with it stop.',
        verb: 'Delete account',
        danger: true,
      },
      () => actions.removePlay.mutate(),
      {
        done: 'Google Play account is deleted',
        failed: 'Could not delete the account',
      },
    )

  return (
    <Page title="Secrets and credentials">
      <Secrets scope="instance" except={PLAY_SECRET} />
      <Section
        title="Store keys"
        action={{
          verb: 'Add key',
          icon: 'plus',
          onAct: () => sheet.open(newKey('app_store')),
        }}
      >
        <For each={listed.data?.keys ?? []} keyed={(key) => key.id}>
          {(key) => (
            <Row
              title={key().name}
              meta={`App Store Connect · ${keyLine(key())}`}
            >
              <Menu
                label={`${key().name} actions`}
                items={[
                  { title: 'Edit', onAct: () => sheet.open(editKey(key())) },
                  { title: 'Delete', onAct: () => void remove(key()) },
                ]}
              />
            </Row>
          )}
        </For>
        <Show when={play()}>
          {(secret) => (
            <Row
              title="Service account"
              meta={`Google Play · Changed ${ago(nowSeconds() - secret().updated_at)}`}
            >
              <Menu
                label="Service account actions"
                items={[
                  {
                    title: 'Replace',
                    onAct: () => sheet.open(newKey('google_play')),
                  },
                  { title: 'Delete', onAct: () => void removePlay() },
                ]}
              />
            </Row>
          )}
        </Show>
      </Section>
      <Sheet
        open={sheet.isOpen()}
        title={sheetTitle()}
        verb="Save"
        pending={actions.save.isPending}
        error={sheet.error(actions.save, 'Could not save the key')}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Show when={!edit()?.id && stores().length > 1 && !replacing()}>
          <Field
            kind="select"
            label="Store"
            value={edit()?.store ?? 'app_store'}
            options={stores()}
            onChange={(store) => sheet.patch({ store, files: [] })}
          />
        </Show>
        <Show when={apple()}>
          <Field
            kind="text"
            label="Name"
            value={edit()?.name ?? ''}
            error={sheet.wrong('name')}
            onChange={sheet.field('name')}
          />
          <Field
            kind="code"
            label="Key ID"
            value={edit()?.keyId ?? ''}
            error={sheet.wrong('keyId')}
            onChange={sheet.field('keyId')}
          />
          <Field
            kind="code"
            label="Issuer ID"
            value={edit()?.issuerId ?? ''}
            error={sheet.wrong('issuerId')}
            onChange={sheet.field('issuerId')}
          />
        </Show>
        <Field
          kind="file"
          label={apple() ? 'Private key' : 'Service account'}
          accept={apple() ? '.p8' : '.json'}
          value={edit()?.files ?? []}
          error={sheet.wrong('files')}
          onChange={sheet.field('files')}
        />
      </Sheet>
    </Page>
  )
}
