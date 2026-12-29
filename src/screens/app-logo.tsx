// The logo of an app: which one it wears, uploading another, and going back
// to the one from its repository.
import { Show } from 'solid-js'
import { logoSaid } from '../data/logo-rules'
import { drawnLogo, useLogoActions, useLogoSource } from '../data/logos'
import { type App, Button, Field, Icon, Row, Sheet } from '../kit'
import { useActionRunner, useSheetDraft } from './screen-helpers'

export function useAppLogo(app: () => App) {
  const id = () => app().id
  const actions = useLogoActions(id)
  const sheet = useSheetDraft<{ files: Array<File> }>(actions.upload)
  const source = useLogoSource(id)
  const runner = useActionRunner()
  const save = async () => {
    const file = sheet.draft()?.files[0]
    if (!file) {
      sheet.refuse('files', 'Choose a picture')
      return
    }
    const picture = await drawnLogo(file)
    if (!picture) {
      sheet.refuse('files', 'This file is not a picture')
      return
    }
    await sheet.submit(() => actions.upload.mutate(picture))
  }
  const remove = () =>
    runner.run(() => actions.remove.mutate(), {
      done: 'Uploaded logo removed',
      failed: 'Could not remove the logo',
    })
  return {
    open: () => sheet.open({ files: [] }),
    source,
    Sheet: () => (
      <Sheet
        open={sheet.isOpen()}
        title="Logo"
        verb="Save"
        pending={actions.upload.isPending}
        error={sheet.error(actions.upload, 'Could not save the logo')}
        onClose={sheet.close}
        onDone={() => void save()}
      >
        <Row app={app()} title={app().name} meta={logoSaid(source())}>
          <Show when={source() === 'custom'}>
            <Button
              quiet
              label="Remove logo"
              pending={actions.remove.isPending}
              onClick={() => void remove()}
            >
              <Icon name="trash" />
            </Button>
          </Show>
        </Row>
        <Field
          kind="file"
          label="Picture"
          accept=".png,.jpg,.jpeg,.webp,.svg"
          value={sheet.draft()?.files ?? []}
          error={sheet.wrong('files')}
          onChange={sheet.field('files')}
        />
      </Sheet>
    ),
  }
}
