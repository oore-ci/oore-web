// Kit: Dial. The wordmark's ring and disc as the one way a state is drawn. A
// ring is open while a thing is on its way and closes into a disc when it is
// done. Every state has its own shape, so none is told by colour alone.
import { createMemo, Match, Show, Switch, untrack } from 'solid-js'

export type StateName =
  | 'ok'
  | 'run'
  | 'wait'
  | 'bad'
  | 'need'
  | 'skip'
  | 'none'
  /** In front of some people: the disc is as large as their share. */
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
  ok: 'done',
  run: 'live-now',
  wait: '',
  bad: 'bad',
  need: 'need',
  skip: '',
  none: '',
  rollout: 'live-now',
  live: 'done',
  halted: 'bad',
  paused: '',
  review: '',
} satisfies Record<StateName, string>

const RADIUS = 19
const ROUND = 2 * Math.PI * RADIUS
/** What is drawn of a run whose usual length nobody knows yet. */
const BEGUN = 0.04
const DISC = 15
const LEAST_DISC = 3.5

const percent = (share: number) => `${Math.round(share * 100)}%`

function Ring(props: { width: number; dash?: string; faint?: boolean }) {
  return (
    <circle
      class={{ ring: true, faint: props.faint }}
      cx="24"
      cy="24"
      r={RADIUS}
      stroke-width={props.width}
      stroke-dasharray={props.dash}
    />
  )
}

function Arc(props: { share: number }) {
  return (
    <circle
      class="arc"
      cx="24"
      cy="24"
      r={RADIUS}
      stroke-width="5.5"
      stroke-dasharray={`${(props.share * ROUND).toFixed(1)} ${ROUND.toFixed(1)}`}
      transform="rotate(-90 24 24)"
    />
  )
}

const DASHES = '5 5.85'
const DOTS = '2 4.63'

export function Dial(props: {
  is: StateName
  /** 0 to 1: how far a run is, or how many people have a release. */
  share?: number
  size?: 'm' | 'l' | 'xl' | 'hero'
  label?: string
}) {
  // A dial that was open when it was drawn closes once, in front of you.
  const first = untrack(() => props.is)
  const share = () => Math.max(0, Math.min(1, props.share ?? 0))
  const label = createMemo(() => {
    if (props.label !== undefined) return props.label
    const word = said[props.is]
    return props.share !== undefined &&
      (props.is === 'run' || props.is === 'rollout')
      ? `${word}, ${percent(share())}`
      : word
  })
  return (
    <svg
      class={['dial', TONE[props.is], props.size, { closes: props.is !== first }]}
      viewBox="0 0 48 48"
      role="img"
      aria-label={label()}
      aria-hidden={props.is === 'none' ? 'true' : undefined}
    >
      <Switch>
        <Match when={props.is === 'ok'}>
          <circle class="disc" cx="24" cy="24" r="21.5" />
          <path class="tick" d="m15 24.5 6.2 6L33.5 18" />
        </Match>
        <Match when={props.is === 'run'}>
          <g class="breathes">
            <Ring width={2.5} dash={DOTS} />
          </g>
          <Arc share={Math.max(BEGUN, share())} />
        </Match>
        <Match when={props.is === 'wait'}>
          <Ring width={4} dash={DASHES} />
        </Match>
        <Match when={props.is === 'bad'}>
          {/* Large, it shows how far the run got before it stopped. */}
          <Show
            when={props.size === 'hero'}
            fallback={
              <>
                <Ring width={4} />
                <path class="cross" d="m17.5 17.5 13 13m0-13-13 13" />
              </>
            }
          >
            <Ring width={2.5} faint />
            <Arc share={Math.max(BEGUN, share())} />
          </Show>
        </Match>
        <Match when={props.is === 'need'}>
          <rect
            class="disc"
            x="9.5"
            y="9.5"
            width="29"
            height="29"
            rx="6"
            transform="rotate(45 24 24)"
          />
        </Match>
        <Match when={props.is === 'skip'}>
          <Ring width={4} faint />
          <path class="cross" d="m12 36 24-24" />
        </Match>
        <Match when={props.is === 'rollout'}>
          <Ring width={3.5} />
          <circle
            class="disc"
            cx="24"
            cy="24"
            r={Math.max(LEAST_DISC, DISC * Math.sqrt(share())).toFixed(1)}
          />
        </Match>
        <Match when={props.is === 'live'}>
          <Ring width={3.5} />
          <circle class="disc" cx="24" cy="24" r="14" />
        </Match>
        <Match when={props.is === 'halted' || props.is === 'paused'}>
          <Ring width={4} />
          <path class="bars" d="M19.5 17v14m9-14v14" />
        </Match>
        <Match when={props.is === 'review'}>
          <Ring width={4} dash={DASHES} />
          <circle class="disc" cx="24" cy="24" r="5" />
        </Match>
      </Switch>
    </svg>
  )
}
