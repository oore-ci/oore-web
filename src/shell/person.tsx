// The signed-in person at the foot of the sidebar: what reaches them, how Oore
// looks here, help, and signing out.
import type { User } from '@oore/client/models'
import { useNavigate } from '@solidjs/router'
import {
  Menu,
  MenuContent,
  MenuGroupLabel,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@ui-sdk/solid/menu'
import { For, Show } from 'solid-js'
import { openKeys } from '../data/find-open'
import { session } from '../data/session'
import { setTheme, theme, themeFrom } from '../data/look'
import { THEME_CHOICES } from '../data/look-choices'
import { signOut } from '../data/sign-in-actions'
import { userName, userRole } from '../data/users'
import { Face } from '../kit/face'
import { Icon } from '../kit/icon'
import { MINE, wallFor } from './places'
import { Tick } from './tick'

const DOCS = 'https://docs.oore.build'

export default function Person(props: {
  /** Absent when the daemon would not say who this is. */
  user?: User
  named: boolean
}) {
  const navigate = useNavigate()
  const name = () => (props.user ? userName(props.user) : 'You')
  const role = () => props.user?.role ?? session().role
  const act = (id: string) => {
    if (id === 'docs') window.open(DOCS, '_blank', 'noopener')
    else if (id === 'keys') openKeys()
    else if (id === 'leave') void signOut()
    else if (id.startsWith('/')) navigate(id)
  }
  return (
    <Menu onAction={(id) => act(String(id))}>
      <MenuTrigger class="who-btn" title={props.named ? name() : undefined}>
        <Face name={name()} />
        <span class="nm">
          <span class="nm">{name()}</span>
          <Show when={role()}>
            {(its) => <small>{userRole({ role: its() })}</small>}
          </Show>
        </span>
        <Icon name="sort" />
      </MenuTrigger>
      <MenuContent align="start" sideOffset={4}>
        <For each={MINE} keyed={(place) => place.href}>
          {(place) => <MenuItem value={place().href}>{place().title}</MenuItem>}
        </For>
        <MenuSeparator />
        <MenuRadioGroup
          value={theme()}
          onValueChange={(id) => setTheme(themeFrom(id))}
        >
          <MenuGroupLabel>Theme</MenuGroupLabel>
          <For each={THEME_CHOICES} keyed={(choice) => choice.id}>
            {(choice) => (
              <MenuRadioItem value={choice().id}>
                {choice().title}
                <MenuItemIndicator>
                  <Tick />
                </MenuItemIndicator>
              </MenuRadioItem>
            )}
          </For>
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem value="keys">Keyboard shortcuts</MenuItem>
        <For each={wallFor(session().role)} keyed={(place) => place.href}>
          {(place) => <MenuItem value={place().href}>{place().title}</MenuItem>}
        </For>
        <MenuItem value="docs">Documentation</MenuItem>
        <MenuSeparator />
        <MenuItem value="leave">Sign out</MenuItem>
      </MenuContent>
    </Menu>
  )
}
