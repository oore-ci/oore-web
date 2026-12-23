// Who is on this instance: people, then the service accounts tools use.
import type { User, UserRole } from '@oore/client/models'
import { listProjectsOptions, listUsersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { appChoices } from '../data/apps'
import { scoped, when } from '../data/cache'
import { client } from '../data/client'
import { links } from '../data/links'
import {
  needsApps,
  reach,
  useMembershipActions,
  useMemberships,
} from '../data/memberships'
import { useUserActions } from '../data/user-actions'
import {
  emailsIn,
  GIVEN_ROLES,
  givenRole,
  notEmail,
  split,
  userRole,
  userEmail,
  userName,
  userStanding,
} from '../data/users'
import { Field, Menu, Page, Row, Section, Sheet, useOverlays } from '../kit'
import { useSheetDraft } from './screen-helpers'
import { useUserMenu } from './user-acts'

const MOST = 200
const MOST_APPS = 100

interface Adding {
  /** A person is invited by email; a service account is named. */
  what: 'person' | 'service'
  name: string
  role: UserRole
  /** The apps they are let into at once. */
  apps: Array<string>
}

export default function Users() {
  const overlays = useOverlays()
  const actions = useUserActions()
  const listed = useQuery(() =>
    scoped(listUsersOptions({ client: client(), query: { limit: MOST } })),
  )
  const sorted = createMemo(() => split(listed.data?.users ?? []))
  const granting = useMembershipActions()
  const sheet = useSheetDraft<Adding>(
    actions.invite,
    actions.addService,
    granting.grant,
  )
  const adding = sheet.draft

  const menu = useUserMenu(actions)
  const memberships = useMemberships(() => true)
  const everyApp = useQuery(() =>
    when(
      scoped(
        listProjectsOptions({ client: client(), query: { limit: MOST_APPS } }),
      ),
      sheet.isOpen(),
    ),
  )
  /** "Developer, 3 apps". Owners and admins are in all of them. */
  const place = (user: User) =>
    [
      userStanding(user),
      userRole(user),
      needsApps(user.role)
        ? reach(user, memberships.isSuccess ? answer(memberships) : undefined)
        : undefined,
    ]
      .filter(Boolean)
      .join(', ')
  const account = (user: () => User) => {
    const items = createMemo(() => menu(user()))
    return (
      <Row
        face={userName(user())}
        title={userName(user())}
        meta={userEmail(user())}
        href={links.user(user().id)}
        end={{ text: place(user()) }}
      >
        <Menu label={`Actions for ${userName(user())}`} items={items()} />
      </Row>
    )
  }

  const add = async () => {
    const now = adding()
    if (!now) return
    const names = now.what === 'person' ? emailsIn(now.name) : [now.name.trim()]
    const wrong = now.what === 'person' ? notEmail(names) : undefined
    if (wrong || !names[0]) {
      sheet.refuse('name', wrong ? `${wrong} is not an email` : 'Type a name')
      return
    }
    const send = (name: string) =>
      now.what === 'person'
        ? actions.invite.mutate({ email: name, role: now.role })
        : actions.addService.mutate({ name, role: now.role })
    await sheet.submit(
      async () => {
        const made = []
        for (const name of names) made.push((await send(name)).user.id)
        if (now.apps.length > 0 && needsApps(now.role)) {
          await granting.grant.mutate({
            userIds: made,
            appIds: now.apps,
            role: now.role === 'developer' ? 'developer' : 'viewer',
          })
        }
      },
      () =>
        overlays.notify(
          `${now.what === 'person' ? 'Invited' : 'Added'} ${
            names.length === 1 ? names[0] : `${names.length} people`
          }`,
        ),
    )
  }
  const sending = () =>
    granting.grant.isError || granting.grant.isPending
      ? granting.grant
      : adding()?.what === 'service'
        ? actions.addService
        : actions.invite
  const open = (what: Adding['what']) =>
    sheet.open({ what, name: '', role: 'developer', apps: [] })

  return (
    <Page
      title="Users"
      action={{ verb: 'Invite person', onAct: () => open('person') }}
    >
      <Section title="People" count={sorted().people.length}>
        <For each={sorted().people} keyed={(user) => user.id}>
          {account}
        </For>
      </Section>
      <Section
        title="Service accounts"
        count={sorted().services.length}
        action={{ verb: 'Add service account', onAct: () => open('service') }}
      >
        <For each={sorted().services} keyed={(user) => user.id}>
          {account}
        </For>
      </Section>
      <Sheet
        open={sheet.isOpen()}
        title={
          adding()?.what === 'service' ? 'Add service account' : 'Invite person'
        }
        verb={adding()?.what === 'service' ? 'Add' : 'Invite'}
        pending={sending().isPending}
        error={sheet.error(sending(), 'Could not add the account')}
        onClose={sheet.close}
        onDone={() => void add()}
      >
        <Field
          kind="text"
          label={adding()?.what === 'service' ? 'Name' : 'Emails'}
          value={adding()?.name ?? ''}
          error={sheet.wrong('name')}
          onChange={sheet.field('name')}
        />
        <Field
          kind="select"
          label="Role"
          value={adding()?.role ?? 'developer'}
          options={GIVEN_ROLES}
          onChange={(next) => {
            const role = givenRole(next)
            if (role) sheet.patch({ role })
          }}
        />
        <Show when={needsApps(adding()?.role ?? 'developer')}>
          <Field
            kind="checks"
            label="Apps"
            value={adding()?.apps ?? []}
            options={appChoices(
              answer(everyApp, sheet.isOpen())?.projects ?? [],
            )}
            onChange={sheet.field('apps')}
          />
        </Show>
      </Sheet>
    </Page>
  )
}
