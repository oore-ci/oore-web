// Kit: State. The one way a state is drawn: a small round mark with a shape
// of its own for each, so none is told by colour alone.
import { createMemo, Match, Switch } from 'solid-js'

export type StateName =
  | 'ok'
  | 'run'
  | 'wait'
  | 'bad'
  | 'need'
  | 'skip'
  | 'none'
  /** In front of some people: the arc is as long as their share. */
  | 'rollout'
  /** In front of everyone. */
  | 'live'
  /** Stopped where it was because something went wrong. */
  | 'halted'
  /** Stopped where it was by a person. */
  | 'paused'
  | 'review'

const said = {
  ok: 'Passed',
  run: 'Running',
  wait: 'Queued',
  bad: 'Failed',
  need: 'Needs you',
  skip: 'Canceled',
  none: '',
  rollout: 'Rolling out',
  live: 'Live',
  halted: 'Halted',
  paused: 'Paused',
  review: 'In review',
} satisfies Record<StateName, string>

const TONE = {
  ok: 'ok',
  run: 'run',
  wait: '',
  bad: 'bad',
  need: 'need',
  skip: '',
  none: '',
  rollout: 'run',
  live: 'ok',
  halted: 'bad',
  paused: '',
  review: '',
} satisfies Record<StateName, string>

const ROUND = 2 * Math.PI * 6
/** What is drawn of a run whose usual length nobody knows yet. */
const UNKNOWN = 0.25
const LEAST = 0.06

const percent = (share: number) => `${Math.round(share * 100)}%`

/** What stands on a filled mark. */
const SIGNS = {
  ok: 'm5 8.2 2.1 2.1L11 6.3',
  live: 'm5 8.2 2.1 2.1L11 6.3',
  bad: 'm5.7 5.7 4.6 4.6m0-4.6-4.6 4.6',
  need: 'M8 4.6v4.2M8 11.2v.01',
  halted: 'M6.3 5.7v4.6m3.4-4.6v4.6',
  paused: 'M6.3 5.7v4.6m3.4-4.6v4.6',
}

const signOf = (is: StateName): string | undefined =>
  new Map<StateName, string>([
    ['ok', SIGNS.ok],
    ['live', SIGNS.live],
    ['bad', SIGNS.bad],
    ['need', SIGNS.need],
    ['halted', SIGNS.halted],
    ['paused', SIGNS.paused],
  ]).get(is)

export function State(props: {
  is: StateName
  /** 0 to 1: how far a run is, or how many people have a release. */
  share?: number
  label?: string
}) {
  const share = () => Math.max(0, Math.min(1, props.share ?? 0))
  const moves = () => props.is === 'run' || props.is === 'rollout'
  const label = createMemo(() => {
    if (props.label !== undefined) return props.label
    const word = said[props.is]
    return props.share !== undefined && moves()
      ? `${word}, ${percent(share())}`
      : word
  })
  const arc = () =>
    props.share === undefined ? UNKNOWN : Math.max(LEAST, share())
  return (
    <svg
      class={['st', TONE[props.is], { turns: props.is === 'run' }]}
      viewBox="0 0 16 16"
      role="img"
      aria-label={label()}
      aria-hidden={props.is === 'none' ? 'true' : undefined}
    >
      <Switch>
        <Match when={signOf(props.is)}>
          {(sign) => (
            <>
              <circle class="disc" cx="8" cy="8" r="7" />
              <path class="sign" d={sign()} />
            </>
          )}
        </Match>
        <Match when={moves()}>
          <circle class="faint" cx="8" cy="8" r="6" />
          <circle
            class="arc"
            cx="8"
            cy="8"
            r="6"
            stroke-dasharray={`${(arc() * ROUND).toFixed(1)} ${ROUND.toFixed(1)}`}
          />
        </Match>
        <Match when={props.is === 'wait' || props.is === 'review'}>
          <circle class="dashes" cx="8" cy="8" r="6" />
        </Match>
        <Match when={props.is === 'skip'}>
          <circle class="ring" cx="8" cy="8" r="6" />
          <path class="ring" d="M5.5 8h5" />
        </Match>
      </Switch>
    </svg>
  )
}
