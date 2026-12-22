// Tester groups: the people a build is sent to in one go.
import type {
  TesterGroup,
  TesterGroupRequest,
  User,
} from '@oore/client/models'

export interface GroupEdit {
  /** The group being changed; absent for a new one. */
  id?: string
  name: string
  members: Array<string>
}

export function newGroup(): GroupEdit {
  return { name: '', members: [] }
}

export function editGroup(group: TesterGroup): GroupEdit {
  return {
    id: group.id,
    name: group.name,
    members: group.members.map((member) => member.user_id),
  }
}

export function groupBody(edit: GroupEdit): TesterGroupRequest {
  return { name: edit.name.trim(), member_user_ids: edit.members }
}

/** Who is in a group, by name, or by email until they have one. */
export function memberNames(
  group: Pick<TesterGroup, 'members'>,
): Array<string> {
  return group.members.map((member) => member.name || member.email)
}

export function memberCount(group: Pick<TesterGroup, 'members'>): string {
  const count = group.members.length
  if (count === 0) return 'No one yet'
  return count === 1 ? '1 person' : `${count} people`
}

/**
 * Who can be put in a group: active people, plus anyone already in it so
 * saving a group never drops a member silently.
 */
export function candidates(
  users: ReadonlyArray<
    Pick<User, 'id' | 'email' | 'display_name' | 'status' | 'kind'>
  >,
  chosen: ReadonlyArray<string>,
) {
  return users
    .filter(
      (user) =>
        chosen.includes(user.id) ||
        (user.status === 'active' && user.kind !== 'service'),
    )
    .map((user) => ({ id: user.id, title: user.display_name || user.email }))
}
