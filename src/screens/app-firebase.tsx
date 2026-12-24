// The Firebase project an app reports to: Crashlytics and Analytics are read
// with one service account, the same as Google Play's where it may.
import { createSignal, Show } from 'solid-js'
import { answer } from '../data/answer'
import { useAppUse } from '../data/version-use'
import { Button, Field, Menu, Row, Section, Sheet, useOverlays } from '../kit'

const ACCOUNTS = [
  { id: 'play', title: 'PLAY_SERVICE_ACCOUNT, used for Google Play' },
  { id: 'new', title: 'A new .json file' },
]
const NO_FILES: Array<File> = []
const PROPERTIES = [
  { id: 'none', title: 'Do not read Analytics' },
  { id: 'shop', title: 'Acme apps, 412345678' },
]

export function Firebase(props: { projectId: string }) {
  const overlays = useOverlays()
  const asked = useAppUse(() => props.projectId)
  const [changed, setChanged] = createSignal<boolean>()
  const connected = () =>
    changed() ?? (asked.isSuccess ? (answer(asked)?.firebase ?? false) : false)
  const [open, setOpen] = createSignal(false)
  const [account, setAccount] = createSignal('play')
  const [files, setFiles] = createSignal(NO_FILES)
  const [property, setProperty] = createSignal('shop')
  const save = () => {
    setChanged(true)
    setOpen(false)
    overlays.notify('Firebase connected. It found 2 apps')
  }
  return (
    <Section title="App health">
      <Row
        state={connected() ? 'ok' : undefined}
        title="Firebase"
        meta={
          connected()
            ? 'acme-apps · Android, iPhone, Analytics'
            : 'Active devices, crashes and key events'
        }
      >
        <Show
          when={connected()}
          fallback={<Button onClick={() => setOpen(true)}>Connect</Button>}
        >
          <Menu
            label="Firebase actions"
            items={[
              { title: 'Change', onAct: () => void setOpen(true) },
              { title: 'Disconnect', onAct: () => void setChanged(false) },
            ]}
          />
        </Show>
      </Row>
      <Sheet
        open={open()}
        title="Firebase"
        verb="Connect"
        onClose={() => setOpen(false)}
        onDone={save}
      >
        <Field
          kind="select"
          label="Service account"
          value={account()}
          options={ACCOUNTS}
          onChange={(next) => setAccount(next)}
        />
        <Show when={account() === 'new'}>
          <Field
            kind="file"
            label="Service account .json"
            accept=".json"
            value={files()}
            onChange={(next) => setFiles(() => next)}
          />
        </Show>
        <Field
          kind="select"
          label="Analytics property"
          value={property()}
          options={PROPERTIES}
          onChange={(next) => setProperty(next)}
        />
      </Sheet>
    </Section>
  )
}
