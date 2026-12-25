// Shared pagination footer for incrementally loaded lists.
import { Show } from 'solid-js'
import { Button, Row } from '../kit'

export function ShowMoreRow(props: {
  shown: number
  total: number
  pending: boolean
  /** A page did not come; pressing asks for it again. */
  failed?: boolean
  onMore: () => void
}) {
  return (
    <Show when={props.shown < props.total}>
      <Row title={`${props.shown} of ${props.total}`}>
        <Button pending={props.pending} onClick={() => props.onMore()}>
          {props.failed ? 'Try again' : 'Show more'}
        </Button>
      </Row>
    </Show>
  )
}
