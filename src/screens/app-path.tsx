// The path an app's releases take, a row for each step in order, with the
// release that stands there. People who own the app change it from here.
import type { ProjectEnvironment } from '@oore/client/models'
import { For, Show } from 'solid-js'
import { links } from '../data/links'
import {
  APPLE_TRACKS,
  APP_STORE,
  isStaged,
  newStep,
  PLAY_TRACKS,
  stepEdit,
  stepError,
  stepLine,
  STORES,
  type StepEdit,
} from '../data/path'
import { usePathActions } from '../data/path-actions'
import { useTracks } from '../data/promotion-actions'
import { stateLabel } from '../data/releases'
import {
  Empty,
  Field,
  Menu,
  Row,
  Section,
  Sheet,
  useOverlays,
  type MenuItem,
} from '../kit'
import { useActionRunner, useSheetDraft } from './screen-helpers'

export function AppPath(props: { projectId: string; edits: boolean }) {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const tracks = useTracks(() => props.projectId)
  const actions = usePathActions(() => props.projectId)
  const steps = tracks.environments
  const sheet = useSheetDraft<StepEdit>(actions.save)
  const edit = sheet.draft
  const save = async () => {
    const now = edit()
    if (!now) return
    const wrong = stepError(now)
    if (wrong) {
      sheet.refuse(...wrong)
      return
    }
    await sheet.submit(
      () =>
        actions.save.mutate({
          edit: now,
          taken: steps().map((step) => step.key),
        }),
      () => overlays.notify('Saved'),
    )
  }
  const move = (step: ProjectEnvironment, position: number) =>
    runner.run(() => actions.move.mutate({ id: step.id, position }), {
      failed: 'Could not move the step',
    })
  const remove = (step: ProjectEnvironment) =>
    runner.confirmAndRun(
      {
        title: `Delete ${step.name}?`,
        consequence: 'Its releases stay. Its promotions go.',
        verb: 'Delete step',
      },
      () => actions.remove.mutate(step.id),
      {
        done: `Deleted ${step.name}`,
        failed: 'Could not delete the step',
      },
    )
  const menu = (step: ProjectEnvironment, at: number): Array<MenuItem> => [
    { title: 'Edit', onAct: () => sheet.open(stepEdit(step)) },
    ...(at > 0
      ? [{ title: 'Move up', onAct: () => void move(step, at - 1) }]
      : []),
    ...(at < steps().length - 1
      ? [{ title: 'Move down', onAct: () => void move(step, at + 1) }]
      : []),
    { title: 'Delete step', onAct: () => void remove(step) },
  ]
  const apple = () => edit()?.store === 'app_store'
  const staged = () => {
    const now = edit()
    return now ? isStaged(now) : false
  }
  return (
    <Show when={steps().length > 0 || props.edits}>
      <Section
        title="Path"
        count={steps().length || undefined}
        action={
          props.edits
            ? { verb: 'Add step', onAct: () => sheet.open(newStep()) }
            : undefined
        }
      >
        <For
          each={steps()}
          keyed={(step) => step.id}
          fallback={<Empty title="Releases go straight to their track" />}
        >
          {(step, index) => {
            const now = () => step().latest_release ?? undefined
            return (
              <Row
                tag={String(index() + 1)}
                title={step().name}
                meta={stepLine(step())}
                href={now() && links.release(now()?.id ?? '')}
                end={
                  now() && {
                    text: [now()?.version_name, now() && stateLabel(now()!)]
                      .filter(Boolean)
                      .join(', '),
                  }
                }
              >
                <Show when={props.edits}>
                  <Menu
                    label={`Actions for ${step().name}`}
                    items={menu(step(), index())}
                  />
                </Show>
              </Row>
            )
          }}
        </For>
        <Sheet
          open={sheet.isOpen()}
          title={edit()?.id ? `Edit ${edit()?.name}` : 'Add a step'}
          verb="Save"
          pending={actions.save.isPending}
          error={sheet.error(actions.save)}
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
          <Show when={!edit()?.id}>
            <Field
              kind="select"
              label="Store"
              value={edit()?.store ?? 'google_play'}
              options={STORES}
              onChange={(next) => {
                const store = STORES.find((each) => each.id === next)?.id
                if (!store) return
                sheet.patch({
                  store,
                  track: store === 'app_store' ? 'testflight' : 'internal',
                  group: '',
                })
              }}
            />
          </Show>
          <Field
            kind="select"
            label="Goes to"
            value={edit()?.track ?? ''}
            options={apple() ? APPLE_TRACKS : PLAY_TRACKS}
            onChange={(track) => sheet.patch({ track, group: '' })}
          />
          <Show when={apple() && edit()?.track !== APP_STORE}>
            <Field
              kind="text"
              label="TestFlight group"
              value={edit()?.group ?? ''}
              error={sheet.wrong('group')}
              onChange={sheet.field('group')}
            />
          </Show>
          <Show when={!apple() && edit()?.track === 'closed'}>
            <Field
              kind="code"
              label="Track name"
              placeholder="closed"
              value={edit()?.group ?? ''}
              onChange={sheet.field('group')}
            />
          </Show>
          <Show when={staged()}>
            <Field
              kind="code"
              label="Opens to, in percent"
              placeholder="5, 20, 50, 100"
              value={edit()?.shares ?? ''}
              error={sheet.wrong('shares')}
              onChange={sheet.field('shares')}
            />
            <Field
              kind="number"
              label="Time between"
              unit="hours"
              value={edit()?.hours ?? 0}
              onChange={sheet.field('hours')}
            />
            <Field
              kind="number"
              label="Stop at a crash rate of"
              unit="%"
              none="Never"
              value={edit()?.crashes ?? 0}
              onChange={sheet.field('crashes')}
            />
          </Show>
          <Show when={apple() && edit()?.track === APP_STORE}>
            <Field
              kind="toggle"
              label="Send for review"
              value={edit()?.review ?? false}
              onChange={sheet.field('review')}
            />
          </Show>
          <Field
            kind="toggle"
            label="Needs approval"
            value={edit()?.approval ?? false}
            onChange={sheet.field('approval')}
          />
        </Sheet>
      </Section>
    </Show>
  )
}
