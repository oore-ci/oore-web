// Who is on this instance: people, then the service accounts tools use.
import type { User, UserRole } from '@oore/client/models'
import { listProjectsOptions, listUsersOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, createSignal, Show } from 'solid-js'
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
  invitedLine,
  isService,
  joinedAt,
  notEmail,
  split,
  userRole,
  userEmail,
  userName,
  userStanding,
} from '../data/users'
import { signInAddress } from '../data/sign-in-address'
import {
  Badge,
  Chip,
  Copy,
  Field,
  Lines,
  Page,
  Row,
  Sheet,
  Table,
  useOverlays,
  When,
  type Column,
} from '../kit'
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
  const everyone = createMemo(() => {
    const { people, services } = split(listed.data?.users ?? [])
    return [...people, ...services]
  })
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
  const columns: [Column<User>, ...Array<Column<User>>] = [
    {
      title: 'User',
      grow: 2,
      cell: (user) => (
        <Lines sub={isService(user) ? 'Service account' : userEmail(user)}>
          {userName(user)}
        </Lines>
      ),
      sort: (a, b) => userName(a).localeCompare(userName(b)),
    },
    {
      title: 'Role',
      keep: true,
      // Without an account that works there is no role to have.
      cell: (user) =>
        user.status === 'disabled' ? '–' : <Chip>{userRole(user)}</Chip>,
      sort: (a, b) => userRole(a).localeCompare(userRole(b)),
    },
    {
      title: 'Apps',
      // Owners and admins are in all of them.
      cell: (user) =>
        needsApps(user.role)
          ? reach(user, memberships.isSuccess ? answer(memberships) : undefined)
          : 'Every app',
    },
    {
      title: 'Status',
      cell: (user) => (
        <Badge
          is={
            user.status === 'disabled'
              ? 'skip'
              : user.status === 'invited'
                ? 'need'
                : 'none'
          }
          text={userStanding(user) ?? 'Active'}
        />
      ),
    },
    {
      title: 'Joined',
      cell: (user) => {
        const at = joinedAt(user)
        return at ? <When at={at} /> : 'Not yet'
      },
      sort: (a, b) => a.created_at - b.created_at,
    },
  ]

  // Oore sends no email, so the address is what the invited people need.
  const [invited, setInvited] = createSignal<Array<string>>([])
  const [telling, setTelling] = createSignal(false)

  const add = async () => {
    const now = adding()
    if (!now) return
    const names = now.what === 'person' ? emailsIn(now.name) : [now.name.trim()]
    const wrong = now.what === 'person' ? notEmail(names) : undefined
    if (wrong || !names[0]) {
      sheet.refuse(
        'name',
        wrong
          ? `${wrong} is not an email`
          : now.what === 'person'
            ? 'Type an email'
            : 'Type a name',
      )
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
      () => {
        if (now.what === 'person') {
          setInvited(names)
          setTelling(true)
        } else overlays.notify(`${names[0]} added`)
      },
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
      action={{
        verb: 'Invite user',
        icon: 'plus',
        onAct: () => open('person'),
      }}
      menu={[{ title: 'Add service account', onAct: () => open('service') }]}
    >
      <Table
        label="Users"
        columns={columns}
        items={everyone()}
        id={(user) => user.id}
        face={userName}
        href={(user) => links.user(user.id)}
        menu={menu}
        find={{
          label: 'Search users',
          text: (user) => `${userName(user)} ${user.email} ${userRole(user)}`,
        }}
        total={everyone().length}
      />
      <Sheet
        open={sheet.isOpen()}
        title={
          adding()?.what === 'service' ? 'Add service account' : 'Invite user'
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
          like={adding()?.what === 'service' ? undefined : 'emails'}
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
      <Sheet
        open={telling()}
        title={invitedLine(invited())}
        verb="Done"
        reads
        onClose={() => setTelling(false)}
        onDone={() => setTelling(false)}
      >
        <Show
          when={signInAddress()}
          fallback={<Row state="need" title="Others cannot open localhost" />}
        >
          {(address) => (
            <Row title="Send them this link">
              <Copy value={address()} label="Sign-in link" />
            </Row>
          )}
        </Show>
        <Row title="Oore does not email invitations" />
      </Sheet>
    </Page>
  )
}
