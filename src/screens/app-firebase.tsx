// The Firebase project an app reports to. Oore reads its Crashlytics with a
// service account, which may be the one Google Play uses.
import { listProjectSecretsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import {
  appIdOf,
  firebaseError,
  firebaseLine,
  NEW_ACCOUNT,
  type FirebaseEdit,
} from '../data/firebase'
import { useFirebase } from '../data/use-firebase'
import { useSecrets } from '../data/secret-actions'
import { freeSecret, PLAY_SECRET } from '../data/store-keys'
import {
  Bad,
  Button,
  Field,
  Menu,
  Row,
  Section,
  Sheet,
  useOverlays,
} from '../kit'
import { useActionRunner, useSheetDraft } from './screen-helpers'

/** The settings of a project; Firebase asks which one. */
const APP_IDS = 'https://console.firebase.google.com/project/_/settings/general'

export function Firebase(props: { projectId: string }) {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const { asked, save, clear } = useFirebase(() => props.projectId)
  const secrets = useQuery(() =>
    optional(
      listProjectSecretsOptions({
        client: client(),
        path: { project_id: props.projectId },
      }),
    ),
  )
  const added = useSecrets(() => ({ projectId: props.projectId }))
  const connection = () => answer(asked)?.connection ?? undefined
  const line = createMemo(() => {
    const now = connection()
    return now && firebaseLine(now)
  })
  const names = () =>
    (answer(secrets)?.secrets ?? []).map((secret) => secret.name)
  const accounts = () => {
    const now = connection()?.service_account_secret
    const known = names()
    if (now && !known.includes(now)) known.unshift(now)
    return [
      ...known.map((name) => ({ id: name, title: name })),
      { id: NEW_ACCOUNT, title: 'A new .json file' },
    ]
  }
  const sheet = useSheetDraft<FirebaseEdit>(save, added.add)
  const open = () => {
    const now = connection()
    sheet.open({
      secret:
        now?.service_account_secret ??
        names().find((name) => name.startsWith(PLAY_SECRET)) ??
        NEW_ACCOUNT,
      files: [],
      android: appIdOf(now, 'android'),
      ios: appIdOf(now, 'ios'),
    })
  }
  const send = async () => {
    const draft = sheet.draft()
    if (!draft || sheet.stopped(firebaseError(draft))) return
    await sheet.submit(
      async () => {
        let secret = draft.secret
        if (secret === NEW_ACCOUNT) {
          secret = freeSecret(names())
          await added.add.mutate({
            name: secret,
            value: await draft.files[0].text(),
          })
          // A second try starts from what the first one stored.
          sheet.patch({ secret })
        }
        await save.mutate({
          service_account_secret: secret,
          android_app_id: draft.android.trim() || null,
          ios_app_id: draft.ios.trim() || null,
        })
      },
      () => overlays.notify('Firebase connected'),
    )
  }
  const disconnect = () =>
    runner.confirmAndRun(
      {
        title: 'Disconnect Firebase?',
        consequence: 'Oore stops reading devices and crashes by version.',
        verb: 'Disconnect',
      },
      () => clear.mutate(),
      {
        done: 'Firebase disconnected',
        failed: 'Could not disconnect Firebase',
      },
    )
  return (
    <Section title="App health">
      <Row
        state={line() && (line()?.wrong ? 'bad' : 'ok')}
        title="Firebase"
        meta={
          <Show
            when={line()?.wrong}
            fallback={line()?.text ?? 'Devices and crashes by version'}
          >
            <Bad>{line()?.text}</Bad>
          </Show>
        }
      >
        <Show
          when={connection()}
          fallback={<Button onClick={open}>Connect</Button>}
        >
          <Menu
            label="Firebase actions"
            items={[
              { title: 'Change', onAct: open },
              { title: 'Disconnect', onAct: () => void disconnect() },
            ]}
          />
        </Show>
      </Row>
      <Sheet
        open={sheet.isOpen()}
        title="Firebase"
        verb="Connect"
        pending={save.isPending || added.add.isPending}
        error={sheet.error(
          [added.add, save].find((sent) => sent.isError),
          'Could not connect Firebase',
        )}
        onClose={sheet.close}
        onDone={() => void send()}
      >
        <Field
          kind="select"
          label="Service account"
          value={sheet.draft()?.secret ?? ''}
          options={accounts()}
          onChange={sheet.field('secret')}
        />
        <Show when={sheet.draft()?.secret === NEW_ACCOUNT}>
          <Field
            kind="file"
            label="Service account .json"
            accept=".json"
            value={sheet.draft()?.files ?? []}
            error={sheet.wrong('files')}
            onChange={sheet.field('files')}
          />
        </Show>
        <Field
          kind="code"
          label="Android app ID"
          value={sheet.draft()?.android ?? ''}
          placeholder="1:1234567890:android:321abc456def7890"
          error={sheet.wrong('android')}
          onChange={sheet.field('android')}
        />
        <Field
          kind="code"
          label="iOS app ID"
          value={sheet.draft()?.ios ?? ''}
          placeholder="1:1234567890:ios:321abc456def7890"
          error={sheet.wrong('ios')}
          onChange={sheet.field('ios')}
        />
        <Row
          title="Find the app IDs"
          meta="Project settings, in the Firebase console"
          href={APP_IDS}
        />
      </Sheet>
    </Section>
  )
}
