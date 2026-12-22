// The board of Home, Builds and the wall: what builds right now, with the
// time each build has left, what waits its turn, and the day as a strip.
import type { Build } from '@oore/client/models'
import { createMemo, For, Show } from 'solid-js'
import { going, hasBegun, waiting } from '../data/board'
import { nowSeconds } from '../data/time'
import type { useDay } from '../data/use-day'
import { Board, Queue, Strip, Ticket } from '../kit'

/** What fits before the queue goes under the fold of a laptop. */
const TICKETS = 5
const WAITING = 5

export function NowBoard(props: {
  /** Builds that run or wait, running ones first. */
  builds: ReadonlyArray<Build>
  /** Builds that ended, to know how long such a build takes. */
  known: ReadonlyArray<Build>
  day: ReturnType<typeof useDay>
}) {
  const tickets = createMemo(() =>
    props.builds
      .filter(hasBegun)
      .slice(0, TICKETS)
      .map((build) => going(build, props.known, nowSeconds())),
  )
  const queue = createMemo(() =>
    props.builds
      .filter((build) => !hasBegun(build))
      .slice(0, WAITING)
      .map((build) => waiting(build, nowSeconds())),
  )
  const quiet = () => tickets().length + queue().length === 0
  return (
    <Board
      label="Now"
      cells
      foot={
        <Strip
          wide
          name={quiet() ? 'Nothing building' : 'Last 24 hours'}
          label={
            quiet() ? `${props.day.line()} in 24 hours` : props.day.line()
          }
          marks={props.day.marks()}
        />
      }
    >
      <Show when={!quiet()}>
        <For each={tickets()} keyed={(ticket) => ticket.id}>
          {(ticket) => (
            <Ticket
              state={ticket().state}
              share={ticket().share}
              big={ticket().big}
              small={ticket().small}
              app={ticket().app}
              title={ticket().title}
              meta={ticket().meta}
              href={ticket().href}
            />
          )}
        </For>
        <Show when={queue().length > 0}>
          <Queue items={queue()} />
        </Show>
      </Show>
    </Board>
  )
}
