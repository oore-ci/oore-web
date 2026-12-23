// Installs a file on the phone it is made for. Where the page is open on
// anything else, a phone takes it from the screen.
import type { Artifact } from '@oore/client/models'
import { createSignal, Show } from 'solid-js'
import { links } from '../data/links'
import { installFor, thisDevice } from '../data/installs'
import { afterInstall } from '../data/phone-code'
import { nowSeconds } from '../data/time'
import { Button, Icon, Sheet, useOverlays } from '../kit'
import { PhoneCode } from './phone-code'
import { useArtifactOpen } from './screen-helpers'

export function InstallButton(props: { file: Artifact; primary?: boolean }) {
  const { openingId, open } = useArtifactOpen()
  const overlays = useOverlays()
  const [showing, setShowing] = createSignal(false)
  const device = thisDevice()
  const mine = () =>
    installFor([props.file], device, nowSeconds()) !== undefined
  const install = async () => {
    const next = afterInstall(device)
    if ((await open(props.file, 'install')) && next) overlays.notify(next)
  }
  const press = () => {
    if (mine()) void install()
    else setShowing(true)
  }
  const close = () => setShowing(false)
  return (
    <>
      <Button
        primary={props.primary}
        pending={openingId() === props.file.id}
        onClick={press}
      >
        <Show
          when={mine()}
          fallback={device === 'other' ? 'Show code' : 'Other phone'}
        >
          <Icon name="install" />
          Install
        </Show>
      </Button>
      <Sheet
        open={showing()}
        title="Install on a phone"
        verb="Done"
        reads
        onClose={close}
        onDone={close}
      >
        <PhoneCode
          value={`${location.origin}${links.build(props.file.build_id)}`}
          label="Opens the build on a phone"
        />
      </Sheet>
    </>
  )
}
