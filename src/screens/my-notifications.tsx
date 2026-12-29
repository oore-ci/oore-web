// What reaches the signed-in person, and how: by email and in this browser.
import type {
  NotificationPreferences,
  NotificationPreferencesResponse,
} from '@oore/client/models'
import { getNotificationPreferencesOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { action, createOptimistic, Show } from 'solid-js'
import { BUILD_EVENTS, buildEvents } from '../data/account'
import { useAccountActions } from '../data/account-actions'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import { look, setLook } from '../data/look'
import { isTester } from '../data/permissions'
import { refusal } from '../data/refusal'
import { session } from '../data/session'
import { Field, Page, Row, Section, useOverlays, Views } from '../kit'
import { Followed } from './followed'
import { usePushToggle } from './push-toggle'
import { useActionRunner } from './screen-helpers'

export default function MyNotifications() {
  const reaches = useQuery(() =>
    optional(getNotificationPreferencesOptions({ client: client() })),
  )
  return <Reaches reaches={answer(reaches)} />
}

/** What this browser says by itself, also where Oore has no email. */
function ThisBrowser() {
  const overlays = useOverlays()
  const push = usePushToggle()
  const tell = async (on: boolean) => {
    if (on) {
      const allowed =
        'Notification' in window &&
        (await Notification.requestPermission()) === 'granted'
      if (!allowed) {
        overlays.notify('This browser blocks notifications')
        return
      }
    }
    setLook({ tells: on })
  }
  return (
    <Section title="This browser">
      <Field
        kind="toggle"
        label="Notify when my builds finish"
        value={look().tells}
        onChange={(on) => void tell(on)}
      />
      <Show when={push.offered()}>
        <Field
          kind="toggle"
          label="Notify about new builds"
          value={push.on()}
          onChange={(on) => void push.turn(on)}
        />
      </Show>
    </Section>
  )
}

function Reaches(props: {
  reaches: NotificationPreferencesResponse | undefined
}) {
  const overlays = useOverlays()
  const actions = useAccountActions()
  const runner = useActionRunner()
  const [preferences, setOptimistic] = createOptimistic(
    () => props.reaches?.preferences,
  )

  const sendDigest = () =>
    runner.run(() => actions.sendDigest.mutate(), {
      done: `Sent to ${props.reaches?.email_address ?? 'you'}`,
      failed: 'Could not send the summary',
    })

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
    <Page title="My notifications">
      <Show when={props.reaches}>
        {(reaches) => (
          <Show when={preferences()}>
            {(chosen) => (
              <>
                <Section title="Notify me about">
                  <Row title="Builds I start">
                    <Views
                      label="Builds I start"
                      value={chosen().my_builds}
                      options={BUILD_EVENTS}
                      onChange={(id) => {
                        const my_builds = buildEvents(id)
                        if (my_builds) choose({ my_builds })
                      }}
                    />
                  </Row>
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
                  <Followed />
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
      <ThisBrowser />
    </Page>
  )
}
