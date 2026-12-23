// Kit: the number kind of Field. Loaded on screens with numeric settings. A
// key it does not take is not dropped in silence: it says what it does take.
import { NumberInput, NumberInputControl } from '@ui-sdk/solid/number-input'
import { Show } from 'solid-js'
import type { NumberField } from './field'
import { useTyped } from './sheet-form'

/** What is wrong with typed or pasted text, or nothing. */
export function refusedText(text: string): string | undefined {
  if (/^\s*[-−]/.test(text)) return 'It cannot be less than 0'
  return /^[\d\s.,]*$/.test(text) ? undefined : 'It takes a number'
}

export default function NumberBox(props: {
  field: NumberField
  onRefuse: (says: string | undefined) => void
}) {
  const typed = useTyped()
  return (
    <>
      <NumberInput
        class="hold"
        min={0}
        format={{ useGrouping: false }}
        value={
          props.field.none && props.field.value === 0 ? null : props.field.value
        }
        onValueChange={(next) => {
          typed(props.field.value, next ?? 0)
          props.field.onChange(next ?? 0)
        }}
      >
        <NumberInputControl
          class="in num"
          inputmode="decimal"
          autocomplete="off"
          placeholder={props.field.none}
          onKeyDown={(event) => {
            const writes =
              event.key.length === 1 &&
              !(event.ctrlKey || event.metaKey || event.altKey)
            if (!writes && event.key !== 'Backspace') return
            const says = writes ? refusedText(event.key) : undefined
            props.onRefuse(says)
            if (says) event.preventDefault()
          }}
          onPaste={(event) => {
            const says = refusedText(event.clipboardData?.getData('text') ?? '')
            props.onRefuse(says)
            if (says) event.preventDefault()
          }}
          onBlur={() => props.onRefuse(undefined)}
        />
      </NumberInput>
      <Show when={props.field.unit}>
        <span>{props.field.unit}</span>
      </Show>
    </>
  )
}
