// Kit: the select kind of Field. Loaded on screens that use a dropdown.
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/solid/select'
import { createMemo, For } from 'solid-js'
import { Chevron } from './chevron'
import type { SelectField } from './field'

export default function SelectBox(props: { field: SelectField }) {
  const items = createMemo(() =>
    props.field.options.map((option) => ({
      value: option.id,
      label: option.title,
    })),
  )
  return (
    <Select
      items={items()}
      value={props.field.value}
      onValueChange={(next) => {
        // An option's id may be '', which stands for "none".
        if (next !== null) props.field.onChange(String(next))
      }}
    >
      <SelectTrigger class="in w sel">
        <SelectValue />
        <Chevron />
      </SelectTrigger>
      <SelectContent sideOffset={4}>
        <For each={props.field.options} keyed={(option) => option.id}>
          {(option) => (
            <SelectItem value={option().id}>{option().title}</SelectItem>
          )}
        </For>
      </SelectContent>
    </Select>
  )
}
