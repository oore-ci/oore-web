// Kit: Views and Filters. Which rows a list shows: a few words beside each
// other, one of them picked, or any of them.
import { Toggle, ToggleGroup } from '@ui-sdk/solid/toggle'
import { For, Show } from 'solid-js'
import type { Option } from './field'
import { Icon } from './icon'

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

/** Any of a few kinds of rows. A tick says that more than one can be on. */
export function Filters(props: {
  label: string
  values: ReadonlyArray<string>
  options: ReadonlyArray<Option>
  onFlip: (id: string) => void
}) {
  return (
    <ToggleGroup
      class="views"
      aria-label={props.label}
      multiple
      value={[...props.values]}
      onValueChange={(next) => {
        const id = props.options.find(
          (each) => next.includes(each.id) !== props.values.includes(each.id),
        )?.id
        if (id !== undefined) props.onFlip(id)
      }}
    >
      <For each={props.options} keyed={(option) => option.id}>
        {(option) => (
          <Toggle value={option().id}>
            <Show when={props.values.includes(option().id)}>
              <Icon name="check" />
            </Show>
            {option().title}
          </Toggle>
        )}
      </For>
    </ToggleGroup>
  )
}
