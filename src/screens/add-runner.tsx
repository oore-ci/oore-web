// Add runner: what to run on the machine, one command under the other. The
// page waits for the machine and says when it is there.
import type { Runner } from '@oore/client/models'
import { createRunnerInvite } from '@oore/client/operations'
import { healthzOptions, listRunnersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import {
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  Show,
} from 'solid-js'
import { answer } from '../data/answer'
import { optional } from '../data/cache'
import { client } from '../data/client'
import {
  BUILDS,
  HERE,
  installCommand,
  joinCommand,
  ONCE,
  RUNS_ON,
  type Machine,
} from '../data/join'
import { links } from '../data/links'
import { pollNow } from '../data/live'
import { isLoopback } from '../data/opening'
import { mutateAction } from '../data/refresh'
import { refusal } from '../data/refusal'
import { ALL_RUNNERS, cameUp } from '../data/runners'
import { session } from '../data/session'
import { ActButton, Command, Page, Row, Section, Tabs } from '../kit'

const WAITS_MS = 3000

export default function AddRunner() {
  const invite = mutateAction<void, { code: string }>(() =>
    createRunnerInvite({ client: client() }),
  )
  const make = () => void invite.mutate().catch(() => undefined)
  // Each visit has a code of its own: the last one may be used up.
  onSettled(make)
  const health = useQuery(() => optional(healthzOptions({ client: client() })))
  const listed = useQuery(() => ({
    ...optional(listRunnersOptions({ client: client(), query: ALL_RUNNERS })),
    refetchInterval: () => pollNow(WAITS_MS),
  }))
  const now = () => answer(listed)?.runners
  // The machines there were at the start are not the one that is awaited.
  const [before, setBefore] = createSignal<ReadonlyArray<Runner>>()
  createEffect(now, (runners) => {
    if (runners) setBefore((had) => had ?? runners)
  })
  const came = createMemo(() =>
    cameUp(before() ?? now() ?? [], now() ?? []).at(0),
  )
  const here = () => session().instance.baseUrl
  const steps = (machine: Machine) => (
    <>
      <Section title="Download" aside={BUILDS[machine]}>
        <Command
          label="Download command"
          lang="sh"
          value={installCommand(answer(health)?.channel)}
        />
      </Section>
      <Section title="Connect" aside={ONCE}>
        <Show when={invite.isSuccess && invite.data}>
          {(made) => (
            <Command
              label="Connect command"
              lang="sh"
              value={joinCommand(here(), made().code)}
            />
          )}
        </Show>
        <Show
          when={invite.isError}
          fallback={
            <Row
              state={came() ? 'ok' : 'run'}
              title={came() ?? 'Waiting for the machine'}
            />
          }
        >
          <Row
            state="bad"
            title={refusal(invite.error, 'Could not make a join code')}
          >
            <ActButton act={{ verb: 'Try again', onAct: make }} />
          </Row>
        </Show>
      </Section>
      <Section title="Use it in a pipeline">
        <Command label="Pipeline line" lang="yaml" value={RUNS_ON[machine]} />
      </Section>
    </>
  )
  return (
    <Page
      title="Add runner"
      crumbs={[{ title: 'Runners', href: links.runners() }]}
      state={
        isLoopback(new URL(here()).hostname)
          ? { is: 'need', text: HERE }
          : undefined
      }
    >
      <Tabs
        label="Machine"
        tabs={[
          { id: 'mac', title: 'Mac', body: () => steps('mac') },
          { id: 'linux', title: 'Linux', body: () => steps('linux') },
        ]}
      />
    </Page>
  )
}
