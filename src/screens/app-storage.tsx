// What becomes of an app's old builds.
import { Show } from 'solid-js'
import { answer } from '../data/answer'
import {
  FOLLOWS,
  keepBody,
  keepEdit,
  keepLine,
  type KeepEdit,
} from '../data/app-retention'
import { TARGETS } from '../data/storage'
import { useAppRetention } from '../data/use-app-retention'
import { Button, Field, Row, Section, Sheet, useOverlays } from '../kit'
import { useSheetDraft } from './screen-helpers'

const AS_ALL = 'Same'

export function AppStorage(props: { projectId: string }) {
  const overlays = useOverlays()
  const { asked, save } = useAppRetention(() => props.projectId)
  const sheet = useSheetDraft<KeepEdit>(save)
  const send = async () => {
    const now = sheet.draft()
    if (!now) return
    await sheet.submit(
      () => save.mutate(keepBody(now)),
      () => overlays.notify('Storage settings saved'),
    )
  }
  return (
    <Show when={answer(asked)}>
      {(now) => (
        <Section title="Storage">
          <Row title="Old builds" meta={keepLine(now())}>
            <Button onClick={() => sheet.open(keepEdit(now()))}>Change</Button>
          </Row>
          <Sheet
            open={sheet.isOpen()}
            title="Old builds"
            verb="Save"
            pending={save.isPending}
            error={sheet.error(save)}
            onClose={sheet.close}
            onDone={() => void send()}
          >
            <Field
              kind="select"
              label="Delete them"
              value={sheet.draft()?.follows ?? 'same'}
              options={[...FOLLOWS]}
              onChange={(id) => {
                const follows = FOLLOWS.find((each) => each.id === id)?.id
                if (follows) sheet.patch({ follows })
              }}
            />
            <Show when={sheet.draft()?.follows === 'own'}>
              <Field
                kind="number"
                label="After"
                unit="days"
                none={AS_ALL}
                value={sheet.draft()?.days ?? 0}
                onChange={sheet.field('days')}
              />
              <Field
                kind="number"
                label="Keep at most"
                unit="builds"
                none={AS_ALL}
                value={sheet.draft()?.builds ?? 0}
                onChange={sheet.field('builds')}
              />
              <Field
                kind="number"
                label="Files up to"
                unit="MB"
                none={AS_ALL}
                value={sheet.draft()?.sizeMb ?? 0}
                onChange={sheet.field('sizeMb')}
              />
              <Field
                kind="select"
                label="What goes"
                value={sheet.draft()?.target ?? ''}
                options={TARGETS}
                onChange={sheet.field('target')}
              />
            </Show>
          </Sheet>
        </Section>
      )}
    </Show>
  )
}
