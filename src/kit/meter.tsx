// Kit: Meter. A value drawn against what it may be: how many tests passed, a
// crash rate beside the rate that halts a rollout. Drawn data, never a
// decoration, and always with its fact in words.
import { Meter as Root, MeterIndicator, MeterTrack } from '@ui-sdk/solid/meter'
import { Show } from 'solid-js'

export function Meter(props: {
  /** What is measured: "Crash rate". */
  label: string
  /** 0 to 1. */
  share: number
  /** The value in words: "2.4%". */
  text: string
  /** Where it may not go past, 0 to 1, drawn as a tick. */
  limit?: number
  /** What the end of the line says, or what the limit is called: "limit 2%", "1 skipped". */
  end?: string
  /** It is past its limit. */
  bad?: boolean
  /** The rest of the line went wrong, and is drawn so. */
  rest?: 'bad'
}) {
  return (
    <Root
      class={['meter', { bad: props.bad, part: props.rest === 'bad' }]}
      style={{
        '--limit':
          props.limit === undefined
            ? undefined
            : `${(props.limit * 100).toFixed(1)}%`,
      }}
      aria-label={props.label}
      aria-valuetext={props.text}
      value={Math.min(1, props.share) * 100}
    >
      <MeterTrack class={{ limited: props.limit !== undefined }}>
        <MeterIndicator />
      </MeterTrack>
      <span class="meter-say">
        <span>
          {props.label} <b>{props.text}</b>
          {/* The tick is not at the end of the line, so neither is its name. */}
          {props.limit !== undefined && props.end && `, ${props.end}`}
        </span>
        <Show when={props.limit === undefined && props.end}>
          <span>{props.end}</span>
        </Show>
      </span>
    </Root>
  )
}
