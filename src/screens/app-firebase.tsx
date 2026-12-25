// The Firebase project an app reports to. Oore reads its Crashlytics with a
// service account, which may be the one Google Play uses.
import { createMemo, Show } from 'solid-js'
import { answer } from '../data/answer'
import {
  useCredentialActions,
  useCredentials,
} from '../data/credential-actions'
import { googleChoices, likely, NEW } from '../data/credentials'
import {
  appIdOf,
  firebaseError,
  firebaseLine,
  type FirebaseEdit,
} from '../data/firebase'
import { useFirebase } from '../data/use-firebase'
import { freeSecret, newKey } from '../data/store-keys'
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
import { AccountFields, WhoField } from './account-fields'
import { useActionRunner, useSheetDraft } from './screen-helpers'

/** The settings of a project; Firebase asks which one. */
const APP_IDS = 'https://console.firebase.google.com/project/_/settings/general'

export function Firebase(props: { projectId: string }) {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const { asked, save, clear } = useFirebase(() => props.projectId)
  const known = useCredentials(() => props.projectId)
  const accounts = useCredentialActions()
  const connection = () => answer(asked)?.connection ?? undefined
  const line = createMemo(() => {
    const now = connection()
    return now && firebaseLine(now)
  })
  const sheet = useSheetDraft<FirebaseEdit>(save, accounts.save)
  /** The account in use, unless it was deleted: then another is wanted. */
  const account = () =>
    connection()?.service_account_secret_present
      ? connection()?.service_account_secret
      : undefined
  const choices = () => googleChoices(known.all(), account())
  /** What is connected, else the first that fits, else a new one. */
  const picked = () => sheet.draft()?.secret || account() || likely(choices())
  const open = () => {
    const now = connection()
    sheet.open({
      secret: '',
      who: 'app',
      keyId: '',
      issuerId: '',
      files: [],
      android: appIdOf(now, 'android'),
      ios: appIdOf(now, 'ios'),
    })
  }
  const send = async () => {
    const draft = sheet.draft()
    if (!draft) return
    let secret = picked()
    if (sheet.stopped(firebaseError({ ...draft, secret }))) return
    await sheet.submit(
      async () => {
        if (secret === NEW) {
          secret = await accounts.save.mutate({
            edit: {
              ...newKey('google_play'),
              name: freeSecret(known.all()),
              files: draft.files,
            },
            scope:
              draft.who === 'everyone'
                ? 'instance'
                : { projectId: props.projectId },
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
        pending={save.isPending || accounts.save.isPending}
        error={sheet.error(
          [accounts.save, save].find((sent) => sent.isError),
          'Could not connect Firebase',
        )}
        onClose={sheet.close}
        onDone={() => void send()}
      >
        <Field
          kind="select"
          label="Service account"
          value={picked()}
          options={choices()}
          onChange={sheet.field('secret')}
        />
        <Show when={picked() === NEW}>
          <AccountFields
            apple={false}
            typed={sheet.draft()}
            wrong={sheet.wrong}
            onType={sheet.patch}
          />
          <WhoField value={sheet.draft()?.who} onChange={sheet.field('who')} />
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
