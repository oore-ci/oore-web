// The signed-in person at the foot of the sidebar: their account, how Oore
// looks here, and signing out.
import type { User } from '@oore/client/models'
import { useNavigate } from '@solidjs/router'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/solid/menu'
import { For } from 'solid-js'
import { setTheme, theme, themeFrom } from '../data/look'
import { THEME_CHOICES } from '../data/look-choices'
import { userRole } from '../data/users'
import { signOut } from '../data/sign-in-actions'
import { Face } from '../kit/face'
import { Icon } from '../kit/icon'

const DOCS = 'https://docs.oore.build'

export default function Person(props: { user: User; named: boolean }) {
  const navigate = useNavigate()
  const name = () => props.user.display_name?.trim() || props.user.email
  const act = (id: string) => {
    if (id === 'account') navigate('/account')
    else if (id === 'docs') window.open(DOCS, '_blank', 'noopener')
    else if (id === 'leave') void signOut()
    else setTheme(themeFrom(id))
  }
  return (
    <Menu onAction={(id) => act(String(id))}>
      <MenuTrigger class="who-btn" title={props.named ? name() : undefined}>
        <Face name={name()} />
        <span class="nm">
          <span class="nm">{name()}</span>
          <small>{userRole(props.user)}</small>
        </span>
        <Icon name="sort" />
      </MenuTrigger>
      <MenuContent align="start" sideOffset={4}>
        <MenuItem value="account">Account</MenuItem>
        <For
          each={THEME_CHOICES.filter((choice) => choice.id !== theme())}
          keyed={(choice) => choice.id}
        >
          {(choice) => (
            <MenuItem value={choice().id}>{choice().title} theme</MenuItem>
          )}
        </For>
        <MenuItem value="docs">Documentation</MenuItem>
        <MenuItem value="leave">Sign out</MenuItem>
      </MenuContent>
    </Menu>
  )
}
