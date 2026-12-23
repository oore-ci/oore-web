// The inbox: what needs you, what is under way and what is done, with the
// one you are on open beside it.
import type { Release } from '@oore/client/models'
import { useLocation } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { createSignal, For, lazy, onSettled, Show } from 'solid-js'
import { links } from '../data/links'
import type { Need } from '../data/needs'
import { can, isTester } from '../data/permissions'
import { session } from '../data/session'
import { useAddsFromFolder } from '../data/use-add-app'
import { Browse, Empty, Group, Page, Pending, Views, type Act } from '../kit'
import { AddApp } from './add-app'
import { FirstSteps } from './first-steps'
import { useGlance } from './glance'
import { BuildItem, NeedItem, ReleaseItem } from './items'
import { useOpenFirst } from './open-first'
import { useTabParam } from './screen-helpers'

/** The days before today fill a short list, and never make it long. */
const DONE = 12

const OPENABLE = /^\/(?:builds|releases|approvals)\//

// A tester has their own page: what to install, not what to fix.
const TesterHome = lazy(() => import('./tester-home'))

export default function Inbox(props: { children?: JSX.Element }) {
  return (
    <Show
      when={isTester(session().role)}
      fallback={<TeamInbox>{props.children}</TeamInbox>}
    >
      <TesterHome />
    </Show>
  )
}

const SHOWS = ['everyone', 'mine'] as const

function TeamInbox(props: { children?: JSX.Element }) {
  const location = useLocation()
  const [show, setShow] = useTabParam(SHOWS, 'everyone', 'show')
  const glance = useGlance(() => show() === 'mine')
  const open = () => location.pathname.startsWith('/inbox/')
  const earlier = () =>
    glance.yesterday().slice(0, Math.max(0, DONE - glance.today().length))
  const first = () => {
    const builds = [...glance.moving(), ...glance.today(), ...earlier()]
    return (
      glance.needs().find((need) => OPENABLE.test(need.href ?? ''))?.href ??
      (builds[0] && links.build(builds[0].id)) ??
      (glance.under()[0] && links.release(glance.under()[0].id))
    )
  }
  useOpenFirst(open, () => {
    const href = glance.settled() ? first() : undefined
    return href && links.beside(location, href)
  })
  /** A list with something to open is about to open it. */
  const beside = () =>
    first() || !glance.settled() ? (
      <Pending />
    ) : (
      <Empty title="Nothing needs you" />
    )
  // What opens beside the list is nearly always a build.
  onSettled(() => void import('./build'))
  return (
    <Show when={glance.apps() > 0} fallback={<NewOore />}>
      <Browse
        title="Inbox"
        href={`${links.home()}${links.narrowed(location)}`}
        open={open()}
        views={
          <Views
            label="Whose builds"
            value={show()}
            onChange={setShow}
            options={[
              { id: 'everyone', title: 'Everyone' },
              { id: 'mine', title: 'Mine' },
            ]}
          />
        }
        list={
          <>
            <Needs needs={glance.needs()} />
            <Show when={glance.moving().length + glance.under().length > 0}>
              <Group title="Under way">
                <For each={glance.moving()} keyed={(build) => build.id}>
                  {(build) => (
                    <BuildItem build={build()} known={glance.known()} />
                  )}
                </For>
                <Releases releases={glance.under()} />
              </Group>
            </Show>
            <Show when={glance.today().length > 0}>
              <Group title="Done today">
                <For each={glance.today()} keyed={(build) => build.id}>
                  {(build) => <BuildItem build={build()} />}
                </For>
              </Group>
            </Show>
            <Show when={earlier().length > 0}>
              <Group title="Yesterday">
                <For each={earlier()} keyed={(build) => build.id}>
                  {(build) => <BuildItem build={build()} />}
                </For>
              </Group>
            </Show>
          </>
        }
      >
        <Show when={open()} fallback={beside()}>
          {props.children}
        </Show>
      </Browse>
    </Show>
  )
}

function Needs(props: { needs: Array<Need> }) {
  return (
    <Show when={props.needs.length > 0}>
      <Group title="Needs you">
        <For each={props.needs} keyed={(need) => need.key}>
          {(need) => <NeedItem need={need()} />}
        </For>
      </Group>
    </Show>
  )
}

function Releases(props: { releases: Array<Release> }) {
  return (
    <For each={props.releases} keyed={(release) => release.id}>
      {(release) => <ReleaseItem release={release()} />}
    </For>
  )
}

/** An Oore without apps: what it still needs, and the first one. */
function NewOore() {
  const [adding, setAdding] = createSignal(false)
  const folder = useAddsFromFolder()
  const firstApp = (): Act | undefined =>
    can(session().role, 'projects:write')
      ? {
          verb: 'Add app',
          onAct: () => {
            setAdding(true)
          },
        }
      : undefined
  return (
    <Page title="New here" name="Inbox">
      <FirstSteps add={firstApp()} />
      <AddApp
        open={adding()}
        folder={folder()}
        onClose={() => setAdding(false)}
      />
    </Page>
  )
}
