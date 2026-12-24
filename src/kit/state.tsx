// Kit: State and Badge. The two ways a state is drawn: a small outline with a
// shape of its own for each, or a word on its colour. Neither is told by
// colour alone.
import { createMemo, Match, Show, Switch } from 'solid-js'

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
  ok: 'Succeeded',
  run: 'Running',
  wait: 'Queued',
  bad: 'Failed',
  need: 'Needs attention',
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

/** The old outlines: a ring round a sign, and a triangle for what waits. */
const RING = 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z'
const HOLD = `${RING}M9.5 9v6M14.5 9v6`
const DONE = `${RING}M8 12.5l2.5 2.5L16 9`
const SIGNS = new Map<StateName, string>([
  ['ok', DONE],
  ['live', DONE],
  ['bad', `${RING}M12 8v4.5M12 16v.01`],
  [
    'need',
    'M5.3 9.5C8.4 4.2 9.9 3 12 3s3.6 1.2 6.7 6.5c3.1 5.2 4 7.7 3 9.5S18.2 21 12 21s-8.7-.2-9.7-2-.1-4.3 3-9.5ZM12 9v4M12 17v.01',
  ],
  ['halted', HOLD],
  ['paused', HOLD],
  ['skip', `${RING}M8 12h8`],
])

const RADIUS = 9
const ROUND = 2 * Math.PI * RADIUS
/** What is drawn of a run whose usual length nobody knows yet. */
const UNKNOWN = 0.25
const LEAST = 0.06

const percent = (share: number) => `${Math.round(share * 100)}%`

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
  /** It ran while this was on screen, and has just come out well. */
  const ends = createMemo((prev?: { was: StateName; now: boolean }) => ({
    was: props.is,
    now:
      prev !== undefined &&
      (prev.was === props.is
        ? prev.now
        : prev.was === 'run' && props.is === 'ok'),
  }))
  const arc = () =>
    props.share === undefined ? UNKNOWN : Math.max(LEAST, share())
  return (
    <svg
      class={[
        'st',
        TONE[props.is],
        { turns: props.is === 'run', ends: ends().now },
      ]}
      viewBox="0 0 24 24"
      role="img"
      aria-label={label()}
      aria-hidden={props.is === 'none' ? 'true' : undefined}
    >
      <Switch>
        <Match when={SIGNS.get(props.is)}>
          {(sign) => <path d={sign()} />}
        </Match>
        <Match when={moves()}>
          <circle class="faint" cx="12" cy="12" r={RADIUS} />
          <circle
            class="arc"
            cx="12"
            cy="12"
            r={RADIUS}
            stroke-dasharray={`${(arc() * ROUND).toFixed(1)} ${ROUND.toFixed(1)}`}
          />
        </Match>
        <Match when={props.is === 'wait' || props.is === 'review'}>
          <circle class="dashes" cx="12" cy="12" r={RADIUS} />
        </Match>
      </Switch>
    </svg>
  )
}

/** Each state's tone as a badge. A rollout is grey: it is going as planned. */
const TINT = {
  ok: 'ok',
  live: 'ok',
  bad: 'bad',
  halted: 'bad',
  need: 'need',
  paused: 'need',
  run: 'run',
  review: 'run',
  wait: 'wait',
  rollout: '',
  skip: '',
  none: '',
} satisfies Record<StateName, string>

/** A state in a word or two, on its own colour. */
export function Badge(props: {
  is: StateName
  /** Said as it is where the state has a better word: "Timed out". */
  text?: string
}) {
  return (
    <span class={['badge', TINT[props.is]]}>
      <Show when={props.is === 'run'}>
        <i />
      </Show>
      {props.text ?? said[props.is]}
    </span>
  )
}
