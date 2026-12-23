// Folds the sidebar away, and brings it back.
import { Button } from '@ui-sdk/solid/button'
import { Icon } from '../kit/icon'

export default function SideToggle(props: {
  open: boolean
  onToggle: () => void
}) {
  return (
    <Button
      class="btn q icon"
      aria-label={props.open ? 'Hide sidebar' : 'Show sidebar'}
      aria-expanded={props.open ? 'true' : 'false'}
      onClick={() => props.onToggle()}
    >
      <Icon name="sidebar" />
    </Button>
  )
}
