// The signed-in person's own page: what reaches them, and signing out.
import type {
  NotificationPreferences,
  NotificationPreferencesResponse,
  User,
} from '@oore/client/models'
import {
  getMeOptions,
  getNotificationPreferencesOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { action, createOptimistic, createSignal, Show } from 'solid-js'
import { accountLine, BUILD_EVENTS, buildEvents } from '../data/account'
import { useAccountActions } from '../data/account-actions'
import { answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
import { isTester } from '../data/permissions'
import { refusal } from '../data/refusal'
import { session } from '../data/session'
import { switchInstance } from '../data/session-edit'
import { signOut } from '../data/sign-in-actions'
import { Field, Page, Section, useOverlays } from '../kit'
import { AccountLook } from './account-look'
import { useOtherOores } from './other-oores'
import { useActionRunner } from './screen-helpers'
import { userName } from '../data/users'

export default function Account() {
  const me = useQuery(() => scoped(getMeOptions({ client: client() })))
  const reaches = useQuery(() =>
    optional(getNotificationPreferencesOptions({ client: client() })),
  )
  return (
    <Show when={me.data?.user}>
      {(user) => <AccountPage user={user()} reaches={answer(reaches)} />}
    </Show>
  )
}

function AccountPage(props: {
  user: User
  reaches: NotificationPreferencesResponse | undefined
}) {
  const overlays = useOverlays()
  const actions = useAccountActions()
  const runner = useActionRunner()
  const [leaving, setLeaving] = createSignal(false)
  const oores = useOtherOores(switchInstance)
  const [preferences, setOptimistic] = createOptimistic(
    () => props.reaches?.preferences,
  )

  const sendDigest = () =>
    runner.run(() => actions.sendDigest.mutate(), {
      done: `Sent to ${props.reaches?.email_address ?? 'you'}`,
      failed: 'Could not send the summary',
    })

  const leave = () => {
    setLeaving(true)
    void signOut()
  }
  let pending: Promise<void> = Promise.resolve()
  const send = async (
    previous: Promise<void>,
    next: NotificationPreferences,
  ): Promise<void> => {
    try {
      await previous
    } catch {
      // Earlier save already reported its refusal; still send the newest choice.
    }
    await actions.save.mutate(next)
  }
  const choose = (change: Partial<NotificationPreferences>): void => {
    const base = preferences()
    if (!base) return
    // The whole set is sent on every change.
    const next = { ...base, ...change }
    const run = send(pending, next)
    pending = run
    void action(function* () {
      setOptimistic(next)
      try {
        yield run
      } catch (cause) {
        overlays.fail(refusal(cause, 'Could not save'))
      }
    })()
  }

  return (
    <Page
      title={userName(props.user)}
      meta={accountLine(props.user)}
      menu={[oores.item]}
      action={{
        verb: 'Sign out',
        plain: true,
        pending: leaving(),
        onAct: leave,
      }}
    >
      <Show when={props.reaches}>
        {(reaches) => (
          <Show when={preferences()}>
            {(chosen) => (
              <>
                <Section title="Notify me about">
                  <Field
                    kind="select"
                    label="Builds I start"
                    value={chosen().my_builds}
                    options={BUILD_EVENTS}
                    onChange={(id) => {
                      const my_builds = buildEvents(id)
                      if (my_builds) choose({ my_builds })
                    }}
                  />
                  <Show when={!isTester(session().role)}>
                    <Field
                      kind="toggle"
                      label="Builds waiting for my approval"
                      value={chosen().approvals}
                      onChange={(approvals) => choose({ approvals })}
                    />
                  </Show>
                  <Field
                    kind="toggle"
                    label="Releases of apps I follow"
                    value={chosen().followed_releases}
                    onChange={(followed_releases) =>
                      choose({ followed_releases })
                    }
                  />
                </Section>
                <Show when={reaches().email_available}>
                  <Section
                    title="Email"
                    aside={reaches().email_address}
                    action={{
                      verb: 'Send summary now',
                      pending: actions.sendDigest.isPending,
                      onAct: () => void sendDigest(),
                    }}
                  >
                    <Field
                      kind="toggle"
                      label="Email me these too"
                      value={chosen().email}
                      onChange={(email) => choose({ email })}
                    />
                    <Field
                      kind="toggle"
                      label="Weekly summary, every Monday"
                      value={chosen().weekly_digest}
                      onChange={(weekly_digest) => choose({ weekly_digest })}
                    />
                  </Section>
                </Show>
              </>
            )}
          </Show>
        )}
      </Show>
      <AccountLook />
      <oores.Rows />
      <oores.Sheet />
    </Page>
  )
}
