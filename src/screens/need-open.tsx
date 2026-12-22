// What a "Needs you" row opens on: for a failed build the step it stopped
// at and the line that says why, for one that waits for approval what would
// run. Either is settled here, without leaving the page.
import { getBuildFailureHintOptions, getBuildOptions } from '@oore/client/solid-query'
import { useNavigate } from '@solidjs/router'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, Show } from 'solid-js'
import { answer } from '../data/answer'
import { useBuildActions } from '../data/build-actions'
import { outcome, personOf } from '../data/builds'
import { optional, when } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import { can } from '../data/permissions'
import { session } from '../data/session'
import { nowSeconds } from '../data/time'
import { Button, Cause, Opened, useOverlays } from '../kit'
import { useActionRunner } from './screen-helpers'

export function NeedOpen(props: { buildId: string; failed: boolean }) {
  const navigate = useNavigate()
  const overlays = useOverlays()
  const runner = useActionRunner()
  const path = () => ({ build_id: props.buildId })
  const found = useQuery(() =>
    optional(getBuildOptions({ client: client(), path: path() })),
  )
  const hint = useQuery(() =>
    when(
      optional(getBuildFailureHintOptions({ client: client(), path: path() })),
      props.failed,
    ),
  )
  const build = createMemo(() =>
    found.isSuccess ? answer(found)?.build : undefined,
  )
  const cause = () =>
    hint.isSuccess ? (answer(hint)?.hint?.cause ?? undefined) : undefined
  const actions = useBuildActions(() => props.buildId)
  const line = () => {
    const now = build()
    if (!now) return undefined
    const what = `#${now.build_number} ${now.commit_title ?? ''}`.trim()
    const how = outcome(now, nowSeconds()).bad
    return [
      what,
      props.failed ? how : now.branch,
      props.failed ? undefined : now.context?.pipeline_name,
      personOf(now),
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const again = async () => {
    const made = await runner.run(() => actions.runAgain.mutate(), {
      failed: 'Could not run the build again',
    })
    if (!made) return
    overlays.notify(`Queued as #${made.build.build_number}`)
    navigate(links.build(made.build.id))
  }
  const approve = () =>
    runner.run(() => actions.approve.mutate(), {
      done: 'Approved',
      failed: 'Could not approve the build',
    })
  return (
    <Opened
      line={line()}
      acts={
        <>
          <Show
            when={props.failed}
            fallback={
              <Show when={build()?.approval?.can_decide}>
                <Button
                  primary
                  pending={actions.approve.isPending}
                  onClick={() => void approve()}
                >
                  Approve
                </Button>
              </Show>
            }
          >
            <Button primary href={links.build(props.buildId)}>
              Open build
            </Button>
          </Show>
          <Show
            when={props.failed && can(session().role, 'builds:write')}
            fallback={
              <Show when={!props.failed}>
                <Button href={links.build(props.buildId)}>Open build</Button>
              </Show>
            }
          >
            <Button
              pending={actions.runAgain.isPending}
              onClick={() => void again()}
            >
              Run again
            </Button>
          </Show>
        </>
      }
    >
      <Show when={cause()}>{(said) => <Cause>{said()}</Cause>}</Show>
    </Opened>
  )
}
