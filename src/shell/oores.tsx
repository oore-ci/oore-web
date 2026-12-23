// Which Oore this is, at the top of the sidebar, and the way to another.
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/solid/menu'
import { For } from 'solid-js'
import { session } from '../data/session'
import { savedInstances, switchInstance } from '../data/session-edit'
import { Icon } from '../kit/icon'
import { useOtherOores } from '../screens/other-oores'
import { Mark } from './wordmark'

const ADD = 'add'

export default function Oores(props: { named: boolean }) {
  const oores = useOtherOores(switchInstance)
  const others = () =>
    savedInstances().filter((each) => each.id !== session().instance.id)
  return (
    <>
      <Menu
        onAction={(id) => {
          if (id === ADD) void oores.item.onAct()
          else switchInstance({ id: String(id) })
        }}
      >
        <MenuTrigger
          class="who-btn"
          title={props.named ? session().instance.label : undefined}
        >
          <span class="tile">
            <Mark />
          </span>
          <span class="nm">{session().instance.label}</span>
          <Icon name="sort" />
        </MenuTrigger>
        <MenuContent align="start" sideOffset={4}>
          <For each={others()} keyed={(other) => other.id}>
            {(other) => <MenuItem value={other().id}>{other().label}</MenuItem>}
          </For>
          <MenuItem value={ADD}>{oores.item.title}</MenuItem>
        </MenuContent>
      </Menu>
      <oores.Sheet />
    </>
  )
}
