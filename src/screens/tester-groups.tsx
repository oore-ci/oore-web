// Tester groups: named sets of people a build is sent to in one go.
import type { TesterGroup } from '@oore/client/models'
import {
  listTesterGroupsOptions,
  listUsersOptions,
} from '@oore/client/solid-query'
import { useQuery } from '@tanstack/solid-query'
import { For } from 'solid-js'
import { answer } from '../data/answer'
import { optional, scoped } from '../data/cache'
import { client } from '../data/client'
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
import {
  Empty,
  Faces,
  Field,
  Menu,
  Page,
  Row,
  Section,
  Sheet,
  useOverlays,
} from '../kit'
import { useActionRunner, useAskedToAdd, useSheetDraft } from './screen-helpers'

export default function TesterGroups() {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const actions = useTesterActions()
  const listed = useQuery(() =>
    scoped(listTesterGroupsOptions({ client: client() })),
  )
  const people = useQuery(() =>
    optional(listUsersOptions({ client: client(), query: { limit: 200 } })),
  )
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
    <Page
      title="Tester groups"
      action={{
        verb: 'New group',
        icon: 'plus',
        onAct: () => sheet.open(newGroup()),
      }}
    >
      <Section title="Groups" count={groups().length}>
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
            answer(people)?.users ?? [],
            edit()?.members ?? [],
          )}
          onChange={sheet.field('members')}
        />
      </Sheet>
    </Page>
  )
}
