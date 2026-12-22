// Kit: Meter. How far a rollout has got: a line filled to the share, with
// the share in text beside it. Drawn data, so it is never a decoration.
import {
  Meter as Root,
  MeterIndicator,
  MeterTrack,
  MeterValue,
} from '@ui-sdk/solid/meter'

export function Meter(props: {
  /** What is measured, for people who hear the page. */
  label: string
  /** 0 to 1. */
  share: number
  /** The same share in words, such as "20%". */
  text: string
  /** It stopped because something went wrong. */
  bad?: boolean
}) {
  return (
    <Root
      class={['meter', { bad: props.bad }]}
      aria-label={props.label}
      aria-valuetext={props.text}
      value={props.share * 100}
    >
      <MeterTrack>
        <MeterIndicator />
      </MeterTrack>
      <MeterValue>{() => props.text}</MeterValue>
    </Root>
  )
}
