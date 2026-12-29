// Loaded on first use: every single key and what it does.
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTitle,
} from '@ui-sdk/solid/dialog'
import { useShortcutHint } from '@ui-sdk/solid/shortcuts'
import { For } from 'solid-js'
import { look } from '../data/look'
import { session } from '../data/session'
import { Row, Section } from '../kit/section'
import { lettersFor } from './keys'

const MOVES = [
  { keys: 'j k', title: 'Next and previous row' },
  { keys: '[ ]', title: 'Previous and next build' },
  { keys: 'p', title: 'Pin or unpin this page' },
  { keys: '?', title: 'This list' },
]

export default function KeysHelp(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const find = useShortcutHint('mod+k')
  const newTab = useShortcutHint('mod+enter')
  const moves = () => [
    { keys: `/ ${find.text()}`, title: 'Find or do anything' },
    { keys: newTab.text(), title: 'Open what was found in a new tab' },
    ...MOVES,
    ...lettersFor(session().role).map((letter) => ({
      keys: `g ${letter.key}`,
      title: letter.title,
    })),
  ]
  return (
    <Dialog open={props.open} onOpenChange={(next) => props.onOpenChange(next)}>
      <DialogBackdrop />
      <DialogContent class="keys">
        <DialogTitle class="sr">Keyboard shortcuts</DialogTitle>
        <Section
          title="Keyboard"
          aside={look().keys ? undefined : 'Single keys are off'}
        >
          <For each={moves()} keyed={(move) => move.keys}>
            {(move) => (
              <Row title={move().title}>
                <kbd>{move().keys}</kbd>
              </Row>
            )}
          </For>
        </Section>
      </DialogContent>
    </Dialog>
  )
}
