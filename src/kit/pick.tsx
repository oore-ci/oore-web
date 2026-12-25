// Kit: Pick. A choice that stands in the head of a page, such as the period
// Insights covers or the app a list is narrowed to, as a button that shows
// what is chosen.
import { Choice } from './choice'
import type { Option } from './field'
import { Icon } from './icon'

export default function Pick(props: {
  label: string
  value: string
  options: ReadonlyArray<Option>
  onChange: (id: string) => void
}) {
  return (
    <Choice {...props} class="btn pick" offset={6}>
      <Icon name="down" />
    </Choice>
  )
}
