// Add runner: one line to run on the machine. The sheet waits for it and says
// when it is there.
import type { Runner } from '@oore/client/models'
import { createRunnerInvite } from '@oore/client/operations'
import { healthzOptions, listRunnersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createEffect, createMemo, createSignal, Show } from 'solid-js'
import { answer } from '../data/answer'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import { copyText } from '../data/files'
import { joinCommand, joinSays } from '../data/join'
import { pollNow } from '../data/live'
import { isLoopback } from '../data/opening'
import { mutateAction } from '../data/refresh'
import { refusal } from '../data/refusal'
import { ALL_RUNNERS, cameUp } from '../data/runners'
import { session } from '../data/session'
import { Callout, Row, Sheet, useOverlays } from '../kit'

const WAITS_MS = 3000

export function AddRunner(props: { open: boolean; onClose: () => void }) {
  const overlays = useOverlays()
  const invite = mutateAction<void, { code: string }>(() =>
    createRunnerInvite({ client: client() }),
  )
  const health = useQuery(() => optional(healthzOptions({ client: client() })))
  const listed = useQuery(() => ({
    ...when(
      optional(listRunnersOptions({ client: client(), query: ALL_RUNNERS })),
      props.open,
    ),
    refetchInterval: () => (props.open ? pollNow(WAITS_MS) : false),
  }))
  const now = () => answer(listed, props.open)?.runners
  const [before, setBefore] = createSignal<ReadonlyArray<Runner>>()
  // Each opening has a code of its own: the last one may be used up.
  createEffect(
    () => props.open,
    (open) => {
      if (!open) return
      invite.reset()
      setBefore(undefined)
      void invite.mutate().catch(() => undefined)
    },
  )
  // The machines there are when it opens are not the one that is awaited.
  createEffect(now, (runners) => {
    if (runners) setBefore((had) => had ?? runners)
  })
  const here = () => session().instance.baseUrl
  const command = () =>
    invite.isSuccess && invite.data
      ? joinCommand(here(), invite.data.code, answer(health)?.channel)
      : undefined
  const came = createMemo(() =>
    cameUp(before() ?? now() ?? [], now() ?? []).at(0),
  )
  const copy = async (text: string) => {
    if (!(await copyText(text))) overlays.notify('Could not copy the command')
  }
  return (
    <Sheet
      open={props.open}
      title="Add runner"
      verb="Done"
      reads
      error={
        invite.isError
          ? refusal(invite.error, 'Could not make a join code')
          : undefined
      }
      onClose={() => props.onClose()}
      onDone={() => props.onClose()}
    >
      <Show when={command()}>
        {(line) => (
          <Callout
            is="none"
            title="Run this on the machine"
            code={line()}
            acts={[{ verb: 'Copy command', onAct: () => void copy(line()) }]}
          >
            {joinSays(isLoopback(new URL(here()).hostname))}
          </Callout>
        )}
      </Show>
      <Row
        state={came() ? 'ok' : 'run'}
        title={came() ?? 'Waiting for the machine'}
      />
    </Sheet>
  )
}
