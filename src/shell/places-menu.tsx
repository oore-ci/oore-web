// A menu of places: the settings in the sidebar, and everything that does
// not fit in a phone's tabs. Loaded after the first paint.
import { useLocation, useNavigate } from '@solidjs/router'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/solid/menu'
import { For } from 'solid-js'
import { pins } from '../data/pins'
import { Icon, type IconName } from '../kit/icon'
import type { Place } from './places'

export default function PlacesMenu(props: {
  title: string
  /** Stands over the title, in a phone's tabs. */
  icon?: IconName
  places: ReadonlyArray<Place>
}) {
  const navigate = useNavigate()
  const location = useLocation()
  /** A phone has no sidebar to keep them in. */
  const places = () => [
    ...pins().filter(
      (pin) => !props.places.some((place) => place.href === pin.href),
    ),
    ...props.places,
  ]
  const here = () =>
    props.places.some(
      (place) =>
        location.pathname === place.href ||
        location.pathname.startsWith(`${place.href}/`),
    )
  return (
    <Menu onAction={(href) => navigate(String(href))}>
      <MenuTrigger class={['btn', { on: here() }]}>
        {props.icon ? <Icon name={props.icon} /> : undefined}
        {props.title}
        {props.icon ? undefined : <Icon name="down" />}
      </MenuTrigger>
      <MenuContent align={props.icon ? 'end' : 'start'} sideOffset={6}>
        <For each={places()} keyed={(place) => place.href}>
          {(place) => <MenuItem value={place().href}>{place().title}</MenuItem>}
        </For>
      </MenuContent>
    </Menu>
  )
}
