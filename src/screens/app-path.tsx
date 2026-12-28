// The path an app's releases take, a row for each step in order. What stands
// on each is in the rows above it, so only an empty step says anything here.
// People who own the app change it from here.
import type { ProjectEnvironment } from '@oore/client/models'
import { createSignal, For, Show } from 'solid-js'
import {
  APPLE_TRACKS,
  APP_STORE,
  channelOptions,
  isStaged,
  named,
  newStep,
  PLAY_TRACKS,
  stepEdit,
  stepError,
  stepLine,
  STORES,
  type StepEdit,
} from '../data/path'
import { usePathActions, useStepChannels } from '../data/path-actions'
import { seesEveryApp } from '../data/permissions'
import { useTracks } from '../data/promotion-actions'
import { session } from '../data/session'
import {
  Button,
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

export function AppPath(props: {
  projectId: string
  edits: boolean
  /** A first step can be added: the app is in a store. */
  starts: boolean
  /** The steps a release stands on. */
  taken: ReadonlySet<string>
}) {
  const overlays = useOverlays()
  const runner = useActionRunner()
  const tracks = useTracks(() => props.projectId)
  const actions = usePathActions(() => props.projectId)
  const steps = tracks.environments
  const sheet = useSheetDraft<StepEdit>(actions.save)
  const edit = sheet.draft
  /** A new step asks where it goes; the rest has its usual value. */
  const [more, setMore] = createSignal(false)
  const open = (step: StepEdit) => {
    setMore(step.id !== undefined)
    sheet.open(step)
  }
  const save = async () => {
    const typed = edit()
    if (!typed) return
    const now = named(typed)
    if (sheet.stopped(stepError(now))) return
    await sheet.submit(
      () =>
        actions.save.mutate({
          edit: now,
          taken: steps().map((step) => step.key),
        }),
      () => overlays.notify(`${now.name} ${now.id ? 'saved' : 'added'}`),
    )
  }
  const move = (step: ProjectEnvironment, position: number) =>
    runner.run(() => actions.move.mutate({ id: step.id, position }), {
      failed: `Could not move ${step.name}`,
    })
  const remove = (step: ProjectEnvironment) =>
    runner.confirmAndRun(
      {
        title: `Delete ${step.name}?`,
        consequence: 'Its releases stay. Its promotions go.',
        verb: 'Delete step',
        danger: true,
      },
      () => actions.remove.mutate(step.id),
      {
        done: `${step.name} deleted`,
        failed: `Could not delete ${step.name}`,
      },
    )
  const menu = (step: ProjectEnvironment, at: number): Array<MenuItem> => [
    { title: 'Edit', onAct: () => open(stepEdit(step)) },
    ...(at > 0
      ? [{ title: 'Move up', onAct: () => void move(step, at - 1) }]
      : []),
    ...(at < steps().length - 1
      ? [{ title: 'Move down', onAct: () => void move(step, at + 1) }]
      : []),
    { title: 'Delete step', onAct: () => void remove(step) },
  ]
  const channels = useStepChannels(
    () => sheet.isOpen() && seesEveryApp(session().role),
  )
  const channelNow = () =>
    steps().find((step) => step.id === edit()?.id)?.notification_channel
  const apple = () => edit()?.store === 'app_store'
  const usualName = () => {
    const now = edit()
    return now && named({ ...now, name: '' }).name
  }
  const staged = () => {
    const now = edit()
    return now ? isStaged(now) : false
  }
  return (
    <Show when={steps().length > 0 || (props.edits && props.starts)}>
      <Section
        title="Path"
        count={steps().length || undefined}
        action={
          props.edits
            ? {
                verb: 'Add',
                says: 'Add step',
                onAct: () => open(newStep()),
              }
            : undefined
        }
      >
        <For
          each={steps()}
          keyed={(step) => step.id}
          fallback={<Empty title="Releases go straight to their track" />}
        >
          {(step, index) => (
            <Row
              title={step().name}
              meta={stepLine(step())}
              end={props.taken.has(step().id) ? undefined : { text: 'Empty' }}
            >
              <Show when={props.edits}>
                <Menu
                  label={`Actions for ${step().name}`}
                  items={menu(step(), index())}
                />
              </Show>
            </Row>
          )}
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
          <Show when={!edit()?.id}>
            <Field
              kind="select"
              label="Store"
              value={edit()?.store ?? 'google_play'}
              options={STORES}
              onChange={(store) =>
                sheet.patch({
                  store,
                  track: store === 'app_store' ? 'testflight' : 'internal',
                  group: '',
                })
              }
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
          <Show
            when={more()}
            fallback={
              <Row
                title={
                  <Button quiet onClick={() => setMore(true)}>
                    More options
                  </Button>
                }
              />
            }
          >
            <Field
              kind="text"
              label="Name"
              value={edit()?.name ?? ''}
              placeholder={usualName()}
              error={sheet.wrong('name')}
              onChange={sheet.field('name')}
            />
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
              <Field
                kind="toggle"
                label="Release to everyone early when healthy"
                value={edit()?.early ?? false}
                onChange={sheet.field('early')}
              />
              <Show when={edit()?.early}>
                <Field
                  kind="number"
                  label="Not before day"
                  unit="of 7"
                  value={edit()?.earlyDay ?? 0}
                  error={sheet.wrong('earlyDay')}
                  onChange={sheet.field('earlyDay')}
                />
                <Field
                  kind="number"
                  label="Hang rate at most"
                  unit="s/hr"
                  none="Not set"
                  value={edit()?.earlyHangs ?? 0}
                  error={sheet.wrong('earlyHangs')}
                  onChange={sheet.field('earlyHangs')}
                />
                <Field
                  kind="number"
                  label="Launch time at most"
                  unit="ms"
                  none="Not set"
                  value={edit()?.earlyLaunch ?? 0}
                  error={sheet.wrong('earlyLaunch')}
                  onChange={sheet.field('earlyLaunch')}
                />
              </Show>
            </Show>
            <Field
              kind="toggle"
              label="Needs approval"
              value={edit()?.approval ?? false}
              onChange={sheet.field('approval')}
            />
            <Show when={channels()}>
              {(listed) => (
                <Field
                  kind="select"
                  label="Notifies"
                  value={edit()?.channel ?? ''}
                  options={channelOptions(
                    listed(),
                    props.projectId,
                    channelNow(),
                  )}
                  onChange={sheet.field('channel')}
                />
              )}
            </Show>
          </Show>
        </Sheet>
      </Section>
    </Show>
  )
}
