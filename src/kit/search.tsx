// Kit: Search. The box over a list that is not a table. A Table has its own.
import { Input } from '@ui-sdk/solid/input'
import type { Finder } from './table'

export function Search(props: Finder) {
  return (
    <div class="tools">
      <Input
        class="in"
        type="search"
        aria-label={props.label}
        placeholder={props.label}
        value={props.value}
        onValueChange={(next) => props.onChange(next)}
      />
    </div>
  )
}
