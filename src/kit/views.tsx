// Kit: Views. Which rows a list shows: a few words beside each other.
import { Toggle, ToggleGroup } from '@ui-sdk/solid/toggle'
import { For } from 'solid-js'
import type { Option } from './field'

export function Views(props: {
  label: string
  value: string
  options: ReadonlyArray<Option>
  onChange: (id: string) => void
}) {
  return (
    <ToggleGroup
      class="views"
      aria-label={props.label}
      value={[props.value]}
      onValueChange={(next) => {
        const id = next.find((each) => each !== props.value)
        if (id !== undefined) props.onChange(String(id))
      }}
    >
      <For each={props.options} keyed={(option) => option.id}>
        {(option) => <Toggle value={option().id}>{option().title}</Toggle>}
      </For>
    </ToggleGroup>
  )
}
