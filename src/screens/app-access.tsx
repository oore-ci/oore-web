// Who is in an app, and with which role.
import type { Project, ProjectMember, ProjectRole } from '@oore/client/models'
import {
  listProjectMemberCandidatesOptions,
  listProjectMembersOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { createMemo, For, Show } from 'solid-js'
import { answer } from '../data/answer'
import {
  APP_ROLES,
  roleTitle,
  rolesFor,
  type useAppActions,
} from '../data/app-actions'
import { scoped, when } from '../data/cache'
import { client } from '../data/client'
import { Empty, Field, Menu, Row, Section, Sheet, useOverlays } from '../kit'
import { useActionRunner, useSheetDraft } from './screen-helpers'

type Actions = ReturnType<typeof useAppActions>

export function Access(props: { project: Project; actions: Actions }) {
  const runner = useActionRunner()
  const path = () => ({ project_id: props.project.id })
  const asked = useQuery(() =>
    scoped(listProjectMembersOptions({ client: client(), path: path() })),
  )
  const overlays = useOverlays()
  const memberSheet = useSheetDraft<{
    people: Array<string>
    role: ProjectRole
  }>(props.actions.addMembers)
  const others = useQuery(() =>
    when(
      scoped(
        listProjectMemberCandidatesOptions({ client: client(), path: path() }),
      ),
      memberSheet.isOpen(),
    ),
  )
  const members = () => answer(asked)?.members ?? []
  const candidates = createMemo(() =>
    others.isSuccess ? others.data.candidates : [],
  )
  const choices = createMemo(() =>
    candidates().map((candidate) => ({
      id: candidate.id,
      title: candidate.display_name ?? candidate.email,
    })),
  )
  /** Everyone is in the app already, so there is nobody to pick. */
  const nobody = () => others.isSuccess && choices().length === 0
  const roleOf = (id: string) =>
    candidates().find((candidate) => candidate.id === id)?.role
  const picked = () =>
    (memberSheet.draft()?.people ?? []).filter((id) => roleOf(id))
  // A QA account can only view, so a role is asked once somebody can hold it.
  const roles = () =>
    picked().length > 0 && picked().every((id) => roleOf(id) === 'qa_viewer')
      ? rolesFor('qa_viewer')
      : APP_ROLES
  const role = () => {
    const chosen = memberSheet.draft()?.role ?? 'developer'
    return roles().find((each) => each.id === chosen)?.id ?? roles()[0].id
  }
  const name = (member: ProjectMember) =>
    member.user_display_name ?? member.user_email

  const add = async () => {
    const people = picked()
    if (nobody()) return memberSheet.close()
    if (people.length === 0) return memberSheet.refuse('people', 'Pick someone')
    const names = choices()
      .filter((choice) => people.includes(choice.id))
      .map((choice) => choice.title)
    await memberSheet.submit(
      () =>
        props.actions.addMembers.mutate(
          people.map((id) => ({
            user_id: id,
            role: rolesFor(roleOf(id)).some((each) => each.id === role())
              ? role()
              : 'viewer',
          })),
        ),
      () =>
        overlays.notify(
          names.length === 1
            ? `${names[0]} is in ${props.project.name}`
            : `${names.length} people are in ${props.project.name}`,
        ),
    )
  }
  const change = (member: ProjectMember, next: ProjectRole) =>
    runner.run(
      () =>
        props.actions.changeMember.mutate({
          userId: member.user_id,
          role: next,
        }),
      {
        done: `${name(member)} is a ${roleTitle(next).toLowerCase()}`,
        failed: `Could not change ${name(member)}`,
      },
    )
  const remove = (member: ProjectMember) =>
    runner.confirmAndRun(
      {
        title: `Remove ${name(member)}?`,
        consequence: `They lose access to ${props.project.name}.`,
        verb: 'Remove',
        danger: true,
      },
      () => props.actions.removeMember.mutate(member.user_id),
      {
        done: `${name(member)} is out of ${props.project.name}`,
        failed: `Could not remove ${name(member)}`,
      },
    )
  const menu = (member: ProjectMember) => [
    ...rolesFor(member.user_role)
      .filter((each) => each.id !== member.role)
      .map((each) => ({
        title: `Make ${each.title.toLowerCase()}`,
        onAct: () => void change(member, each.id),
      })),
    { title: 'Remove', onAct: () => void remove(member) },
  ]

  return (
    <Section
      title="Access"
      count={members().length}
      action={{
        verb: 'Add person',
        icon: 'plus',
        onAct: () => memberSheet.open({ people: [], role: 'developer' }),
      }}
    >
      <For each={members()} keyed={(member) => member.user_id}>
        {(member) => (
          <Row
            face={name(member())}
            title={name(member())}
            meta={roleTitle(member().role)}
          >
            <Menu label={`${name(member())} actions`} items={menu(member())} />
          </Row>
        )}
      </For>
      <Sheet
        open={memberSheet.isOpen()}
        title={`Add to ${props.project.name}`}
        verb={nobody() ? 'Done' : 'Add'}
        pending={props.actions.addMembers.isPending}
        reads={nobody()}
        error={memberSheet.error(
          props.actions.addMembers,
          'Could not add them',
        )}
        onClose={memberSheet.close}
        onDone={() => void add()}
      >
        <Show
          when={!nobody()}
          fallback={<Empty title="Everyone is in this app already" />}
        >
          <Field
            kind="checks"
            label="People"
            value={picked()}
            options={choices()}
            error={memberSheet.wrong('people')}
            onChange={memberSheet.field('people')}
          />
          <Field
            kind="select"
            label="As"
            value={role()}
            options={roles()}
            onChange={(next) => {
              const matched = APP_ROLES.find((each) => each.id === next)
              if (matched) memberSheet.patch({ role: matched.id })
            }}
          />
        </Show>
      </Sheet>
    </Section>
  )
}
