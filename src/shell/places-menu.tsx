// What does not fit in a phone's tabs, in the groups the sidebar has: places,
// what a person pinned, the settings, and their account last. Loaded after
// the first paint.
import { useLocation, useNavigate } from '@solidjs/router'
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuTrigger,
} from '@ui-sdk/solid/menu'
import { createMemo, For, Show } from 'solid-js'
import { pins } from '../data/pins'
import { session } from '../data/session'
import { Icon } from '../kit/icon'
import { isHere, settingGroups, type Place } from './places'

const ACCOUNT: Place = { title: 'Account', href: '/account' }

export default function PlacesMenu(props: {
  /** The places that are not in the tabs. */
  places: ReadonlyArray<Place>
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const groups = createMemo(
    (): Array<{ title?: string; places: ReadonlyArray<Place> }> => {
      const settings = settingGroups(session().role).map((group) => ({
        title: group.title ?? 'Settings',
        places: group.places,
      }))
      return [
        { places: props.places },
        { title: 'Pinned', places: pins() },
        ...settings,
        { title: 'You', places: [ACCOUNT] },
      ].filter((group) => group.places.length > 0)
    },
  )
  /** A pinned build is under Builds, which has a tab of its own. */
  const here = () =>
    groups().some(
      (group) =>
        group.title !== 'Pinned' &&
        group.places.some((place) => isHere(location.pathname, place.href)),
    )
  return (
    <Menu onAction={(href) => navigate(String(href))}>
      <MenuTrigger class={['btn', { on: here() }]}>
        <Icon name="more" />
        More
      </MenuTrigger>
      <MenuContent align="end" sideOffset={6}>
        <For each={groups()} keyed={(group) => group.title}>
          {(group) => (
            <MenuGroup>
              <Show when={group().title}>
                <MenuGroupLabel>{group().title}</MenuGroupLabel>
              </Show>
              <For each={group().places} keyed={(place) => place.href}>
                {(place) => (
                  <MenuItem
                    value={place().href}
                    aria-current={
                      isHere(location.pathname, place().href)
                        ? 'page'
                        : undefined
                    }
                  >
                    {place().title}
                  </MenuItem>
                )}
              </For>
            </MenuGroup>
          )}
        </For>
      </MenuContent>
    </Menu>
  )
}
