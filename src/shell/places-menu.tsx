// What does not fit in a phone's tabs, in the groups the sidebar has: what a
// person pinned, places, what is their own, and the settings. Loaded after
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
import type { KeptPlace } from '../data/kept-places'
import { pins } from '../data/pins'
import { session } from '../data/session'
import { signOut } from '../data/sign-in-actions'
import { Cover } from '../kit/cover'
import { Drawing } from '../kit/drawing'
import { Icon } from '../kit/icon'
import { iconOf } from './icon-of'
import { isHere, MINE, settingGroups, type Place } from './places'

const LEAVE = 'leave'

/** The logo of the app it is about, or the drawing of its place. */
function Mark(props: { place: KeptPlace }) {
  const app = () => {
    const { app: id, of, title } = props.place
    return id ? { id, name: of ?? title } : undefined
  }
  return (
    <Show when={app()} fallback={<Drawing d={iconOf(props.place.href)} />}>
      {(its) => <Cover app={its()} size="s" quiet />}
    </Show>
  )
}

export default function PlacesMenu(props: {
  /** The places that are not in the tabs. */
  places: ReadonlyArray<Place>
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const groups = createMemo(
    (): Array<{ title?: string; places: ReadonlyArray<KeptPlace> }> => {
      const settings = settingGroups(session().role).map((group) => ({
        title: group.title ?? 'Settings',
        places: group.places,
      }))
      return [
        { title: 'Pinned', places: pins() },
        { places: props.places },
        {
          title: 'You',
          places: [...MINE, { title: 'Sign out', href: LEAVE }],
        },
        ...settings,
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
    <Menu
      onAction={(href) => {
        if (href === LEAVE) void signOut()
        else navigate(String(href))
      }}
    >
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
                    <Mark place={place()} />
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
