// The Firebase project an app reports to. Oore reads its Crashlytics with a
// service account, which may be the one Google Play uses.
import type {
  ProjectFirebaseApp,
  ProjectFirebaseConnection,
} from '@oore/client/models'
import { getProjectStoresOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer, coming, known as knownNow } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import {
  useCredentialActions,
  useCredentials,
} from '../data/credential-actions'
import {
  googleChoices,
  keyGoes,
  lastUse,
  likely,
  NEW,
  sharedInstead,
} from '../data/credentials'
import {
  appChoices,
  appIdOf,
  firebaseError,
  firebaseLine,
  refusals,
  sameApp,
  type FirebaseEdit,
  type Phone,
  type Refusal,
} from '../data/firebase'
import { links } from '../data/links'
import { rowState } from '../data/store-status'
import { useFirebase, useFirebaseApps } from '../data/use-firebase'
import { useCheckStores } from '../data/use-vitals'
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
  type MenuItem,
} from '../kit'
import { AccountFields, WhoField } from './account-fields'
import { useActionRunner, useSheetDraft } from './screen-helpers'
import { FixButton, useDetails } from './store-trouble'

/** The settings of a project; Firebase asks which one. */
const APP_IDS = 'https://console.firebase.google.com/project/_/settings/general'
const PHONES = [
  { phone: 'android', label: 'Android app', hash: 'android' },
  { phone: 'ios', label: 'iPhone app', hash: 'ios' },
] as const satisfies ReadonlyArray<{
  phone: Phone
  label: string
  hash: string
}>

/** Nobody has said which app yet, so the one of the store is offered. */
const UNTOLD = '?'

/** What Firebase refuses, with the button that helps. */
function Refused(props: {
  refusal: Refusal
  onChange: (() => void) | undefined
}) {
  const details = useDetails(() => props.refusal.title)
  return (
    <Row
      wrap
      state="bad"
      title={props.refusal.title}
      meta={<Bad>{props.refusal.problem.message}</Bad>}
    >
      <FixButton problem={props.refusal.problem} onChange={props.onChange} />
      <Button quiet onClick={() => details.open(props.refusal.problem)}>
        Details
      </Button>
      <details.Sheet />
    </Row>
  )
}

/** On the Health tab: always there, connected or not. */
export function FirebaseHealth(props: {
  projectId: string
  connects: boolean
  onChange: () => void
}) {
  const { asked } = useFirebase(() => props.projectId)
  const now = () => knownNow(asked)
  const connection = () => now()?.connection ?? undefined
  const refused = createMemo(() => refusals(connection()?.apps ?? []))
  return (
    <Show when={now() && (connection() || props.connects)}>
      <Section>
        <Show when={!refused().some((each) => each.whole)}>
          <Row
            state={connection() && stateOf(connection()?.apps ?? [])}
            title={connection() ? 'Firebase' : 'Connect Firebase'}
            meta={lineOf(connection()) ?? 'Devices and crashes by version'}
            href={props.connects ? links.appStores(props.projectId) : undefined}
          />
        </Show>
        <For each={refused()} keyed={(each) => each.title}>
          {(refusal) => (
            <Refused
              refusal={refusal()}
              onChange={props.connects ? () => props.onChange() : undefined}
            />
          )}
        </For>
      </Section>
    </Show>
  )
}

const lineOf = (now: ProjectFirebaseConnection | undefined) =>
  now && firebaseLine(now).text

/** One mark for both phones. One that is refused has a row of its own. */
function stateOf(apps: ReadonlyArray<ProjectFirebaseApp>) {
  const states = apps.map((app) => rowState(app.status))
  return (
    (['run', 'ok', 'bad'] as const).find((each) => states.includes(each)) ??
    'wait'
  )
}

export function Firebase(props: { projectId: string }) {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const { asked, save, clear } = useFirebase(() => props.projectId)
  const known = useCredentials(() => props.projectId)
  const accounts = useCredentialActions()
  const read = useCheckStores()
  const connection = () => answer(asked)?.connection ?? undefined
  const line = createMemo(() => {
    const now = connection()
    return now && firebaseLine(now)
  })
  const gone = () => connection()?.service_account_secret_present === false
  const refused = createMemo(() =>
    gone() ? [] : refusals(connection()?.apps ?? []),
  )
  /** What stops both phones stands on the row of the connection itself. */
  const whole = () => refused().find((each) => each.whole)?.problem
  const details = useDetails(() => 'Firebase')
  const sheet = useSheetDraft<FirebaseEdit>(save, accounts.save)
  /** The account in use, unless it was deleted: then another is wanted. */
  const account = () =>
    gone() ? undefined : (connection()?.credential_id ?? undefined)
  const choices = () =>
    googleChoices(known.all(), {
      id: account(),
      name: connection()?.service_account_secret ?? '',
    })
  /** What is connected, else the first that fits, else a new one. */
  const picked = () => sheet.draft()?.secret || account() || likely(choices())
  const listed = useFirebaseApps(
    () => props.projectId,
    () => (sheet.isOpen() && picked() !== NEW ? picked() : undefined),
  )
  const looking = () => sheet.isOpen() && picked() !== NEW && coming(listed)
  const apps = () => (picked() === NEW ? [] : (knownNow(listed)?.apps ?? []))
  const stores = useQuery(() =>
    optional(
      getProjectStoresOptions({
        client: client(),
        path: { project_id: props.projectId },
      }),
    ),
  )
  /** What is typed or picked, else the app the store connection names. */
  const appId = (phone: Phone): string => {
    const now = sheet.draft()?.[phone]
    if (now === undefined || now !== UNTOLD) return now ?? ''
    const known = knownNow(stores)
    return sameApp(
      apps(),
      phone,
      phone === 'ios'
        ? known?.app_store?.bundle_id
        : known?.google_play?.package_name,
    )
  }
  const open = () => {
    const now = connection()
    sheet.open({
      secret: '',
      who: 'app',
      keyId: '',
      issuerId: '',
      files: [],
      android: now ? appIdOf(now, 'android') : UNTOLD,
      ios: now ? appIdOf(now, 'ios') : UNTOLD,
    })
  }
  const send = async () => {
    const draft = sheet.draft()
    if (!draft) return
    let secret = picked()
    const ids = { android: appId('android'), ios: appId('ios') }
    if (sheet.stopped(firebaseError({ ...draft, ...ids, secret }))) return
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
        await connect(secret, ids)
      },
      () => overlays.notify('Firebase connected'),
    )
  }
  const connect = (id: string, ids: Record<Phone, string>) =>
    save.mutate({
      credential_id: id,
      android_app_id: ids.android.trim() || null,
      ios_app_id: ids.ios.trim() || null,
    })
  const key = () => known.all().find((each) => each.id === account())
  const disconnect = () => {
    const now = key()
    const goes = now && lastUse(now, 'firebase') ? now.id : undefined
    return runner.confirmAndRun(
      {
        title: 'Disconnect Firebase?',
        consequence: `Oore stops reading devices and crashes by version.${keyGoes(now, 'firebase')}`,
        verb: 'Disconnect',
      },
      async () => {
        await clear.mutate()
        if (goes) await accounts.remove.mutate(goes)
      },
      {
        done: 'Firebase disconnected',
        failed: 'Could not disconnect Firebase',
      },
    )
  }
  const instead = () => sharedInstead(known.all(), account())
  const useShared = (id: string) =>
    runner.run(
      () =>
        connect(id, {
          android: appIdOf(connection(), 'android'),
          ios: appIdOf(connection(), 'ios'),
        }),
      {
        done: 'Firebase uses the shared account',
        failed: 'Could not change the account',
      },
    )
  const menu = (): Array<MenuItem> => [
    ...details.item(whole()),
    {
      title: 'Check now',
      onAct: () =>
        void runner.run(() => read.mutate(props.projectId), {
          failed: 'Could not check Firebase',
        }),
    },
    { title: 'Change', onAct: open },
    ...(instead()
      ? [
          {
            title: 'Use the shared account',
            onAct: () => void useShared(instead()?.id ?? ''),
          },
        ]
      : []),
    { title: 'Disconnect', onAct: () => void disconnect() },
  ]
  return (
    <Section title="App health">
      <Row
        state={
          connection() && (gone() ? 'bad' : stateOf(connection()?.apps ?? []))
        }
        title="Firebase"
        meta={
          <Show
            when={gone() || whole()}
            fallback={line()?.text ?? 'Devices and crashes by version'}
          >
            <Bad>{whole()?.message ?? line()?.text}</Bad>
          </Show>
        }
      >
        <Show
          when={connection()}
          fallback={<Button onClick={open}>Connect</Button>}
        >
          <FixButton problem={whole()} onChange={open} />
          <Menu label="Firebase actions" items={menu()} />
        </Show>
        <details.Sheet />
      </Row>
      <For
        each={refused().filter((each) => !each.whole)}
        keyed={(each) => each.title}
      >
        {(refusal) => <Refused refusal={refusal()} onChange={open} />}
      </For>
      <Sheet
        open={sheet.isOpen()}
        title="Firebase"
        verb="Save"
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
        <For each={PHONES}>
          {({ hash, label, phone }) => (
            <Show
              when={looking() || apps().length > 0}
              fallback={
                <Field
                  kind="code"
                  label={`${label} ID`}
                  value={appId(phone)}
                  placeholder={`1:1234567890:${hash}:321abc456def7890`}
                  error={sheet.wrong(phone)}
                  onChange={sheet.field(phone)}
                />
              }
            >
              <Field
                kind="select"
                label={label}
                value={appId(phone)}
                options={
                  looking()
                    ? [{ id: appId(phone), title: 'Looking in Firebase' }]
                    : appChoices(apps(), phone, appId(phone))
                }
                error={sheet.wrong(phone)}
                onChange={sheet.field(phone)}
              />
            </Show>
          )}
        </For>
        <Show when={!looking() && apps().length === 0}>
          <Row
            title="Find the app IDs"
            meta="Project settings, in the Firebase console"
            href={APP_IDS}
          />
        </Show>
      </Sheet>
    </Section>
  )
}
