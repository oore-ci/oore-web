// A group of the sidebar under its name, which folds it.
import type { JSX } from '@solidjs/web'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/solid/collapsible'
import { look, setLook } from '../data/look'
import { useSmall } from '../data/narrow'
import { Icon } from '../kit/icon'

export function SideGroup(props: {
  title: string
  /** What can be done with the group, beside its name. */
  acts?: JSX.Element
  children: JSX.Element
}) {
  const small = useSmall()
  /** Shut to icons it has no name to press, so it shows what it has. */
  const open = () =>
    (small() ? look().slim : look().shut) ||
    !look().closed.includes(props.title)
  const turn = (next: boolean) =>
    setLook({
      closed: [
        ...look().closed.filter((title) => title !== props.title),
        ...(next ? [] : [props.title]),
      ],
    })
  return (
    <nav aria-label={props.title}>
      <Collapsible open={open()} onOpenChange={turn}>
        <div class="keeps">
          <CollapsibleTrigger class="nav-title">
            {props.title}
            <Icon name="down" />
          </CollapsibleTrigger>
          {props.acts}
        </div>
        <CollapsiblePanel>{props.children}</CollapsiblePanel>
      </Collapsible>
    </nav>
  )
}
