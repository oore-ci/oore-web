// Tester groups: named sets of people a build is sent to in one go.
import type { TesterGroup } from '@oore/client/models'
import { listTesterGroupsOptions } from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { For, Show } from 'solid-js'
import { answer } from '../data/answer'
import { scoped } from '../data/cache'
import { client } from '../data/client'
import { seesEveryApp } from '../data/permissions'
import { session } from '../data/session'
import { useTesterActions } from '../data/tester-actions'
import {
  candidates,
  editGroup,
  groupBody,
  memberCount,
  memberNames,
  newGroup,
  type GroupEdit,
} from '../data/testers'
import { useEveryUser } from '../data/use-every-user'
import {
  Empty,
  Faces,
  Field,
  Menu,
  Row,
  Section,
  Sheet,
  useOverlays,
} from '../kit'
import { useActionRunner, useAskedToAdd, useSheetDraft } from './screen-helpers'

export function TesterGroups() {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const actions = useTesterActions()
  const listed = useQuery(() =>
    scoped(listTesterGroupsOptions({ client: client() })),
  )
  /** Everyone may see who tests; owners and admins say who does. */
  const edits = () => seesEveryApp(session().role)
  const people = useEveryUser(edits)
  const groups = () => listed.data?.groups ?? []
  const sheet = useSheetDraft<GroupEdit>(actions.save)
  const edit = sheet.draft
  useAskedToAdd(() => sheet.open(newGroup()))

  const save = async () => {
    const now = edit()
    if (!now) return
    const name = now.name.trim()
    if (name === '') return sheet.refuse('name', 'Name the group')
    const taken = groups().some(
      (group) =>
        group.id !== now.id && group.name.toLowerCase() === name.toLowerCase(),
    )
    if (taken) return sheet.refuse('name', 'Another group has this name')
    await sheet.submit(
      () => actions.save.mutate({ id: now.id, body: groupBody(now) }),
      (saved) => overlays.notify(`${saved.name} ${now.id ? 'saved' : 'added'}`),
    )
  }
  const remove = (group: TesterGroup) =>
    runner.confirmAndRun(
      {
        title: `Delete ${group.name}?`,
        consequence: 'Builds already sent to it stay installed.',
        verb: 'Delete group',
        danger: true,
      },
      () => actions.remove.mutate(group.id),
      {
        done: `${group.name} is deleted`,
        failed: `Could not delete ${group.name}`,
      },
    )

  return (
    <>
      <Section
        title="Groups"
        count={groups().length || undefined}
        action={
          edits()
            ? {
                verb: 'New group',
                icon: 'plus',
                onAct: () => sheet.open(newGroup()),
              }
            : undefined
        }
      >
        <For
          each={groups()}
          keyed={(group) => group.id}
          fallback={<Empty title="No tester groups yet" />}
        >
          {(group) => (
            <Row
              title={group().name}
              meta={memberCount(group())}
              drawing={<Faces names={memberNames(group())} />}
            >
              <Show when={edits()}>
                <Menu
                  label={`${group().name} actions`}
                  items={[
                    {
                      title: 'Edit',
                      onAct: () => sheet.open(editGroup(group())),
                    },
                    { title: 'Delete', onAct: () => void remove(group()) },
                  ]}
                />
              </Show>
            </Row>
          )}
        </For>
      </Section>
      <Sheet
        open={sheet.isOpen()}
        title={edit()?.id ? 'Edit group' : 'New group'}
        verb="Save"
        pending={actions.save.isPending}
        error={sheet.error(actions.save, 'Could not save the group')}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Field
          kind="text"
          label="Name"
          value={edit()?.name ?? ''}
          error={sheet.wrong('name')}
          onChange={sheet.field('name')}
        />
        <Field
          kind="checks"
          label="Members"
          value={edit()?.members ?? []}
          options={candidates(
            (people.isSuccess ? answer(people) : undefined)?.users ?? [],
            edit()?.members ?? [],
          )}
          onChange={sheet.field('members')}
        />
      </Sheet>
    </>
  )
}
