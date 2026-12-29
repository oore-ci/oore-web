// What the sidebar lists, chosen in the sidebar itself.
import { useNavigate } from '@solidjs/router'
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIndicator,
  MenuSeparator,
  MenuTrigger,
} from '@ui-sdk/solid/menu'
import { For } from 'solid-js'
import { look, setLook } from '../data/look'
import { SIDE_CHOICES } from '../data/look-choices'
import { Icon } from '../kit/icon'
import { MINE } from './places'
import { Tick } from './tick'

export default function SideChoices() {
  const navigate = useNavigate()
  return (
    <Menu>
      <MenuTrigger
        class="btn q icon"
        aria-label="Customize sidebar"
        title="Customize sidebar"
      >
        <Icon name="filter" />
      </MenuTrigger>
      <MenuContent align="end" sideOffset={4}>
        <MenuGroup>
          <MenuGroupLabel>Show in sidebar</MenuGroupLabel>
          <For each={SIDE_CHOICES} keyed={(list) => list.id}>
            {(list) => (
              <MenuCheckboxItem
                value={list().id}
                checked={look()[list().id]}
                onCheckedChange={(on) => setLook({ [list().id]: on })}
              >
                {list().title}
                <MenuItemIndicator>
                  <Tick />
                </MenuItemIndicator>
              </MenuCheckboxItem>
            )}
          </For>
        </MenuGroup>
        <MenuSeparator />
        <MenuItem value="preferences" onSelect={() => navigate(MINE[1].href)}>
          Preferences
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}
