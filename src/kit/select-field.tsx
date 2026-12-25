// Kit: the select kind of Field. Loaded on screens that use a dropdown.
import { Chevron } from './chevron'
import { Choice } from './choice'
import type { SelectField } from './field'

export default function SelectBox(props: { field: SelectField }) {
  return (
    <Choice
      class="in w sel"
      value={props.field.value}
      options={props.field.options}
      offset={4}
      onChange={(id) => props.field.onChange(id)}
    >
      <Chevron />
    </Choice>
  )
}
