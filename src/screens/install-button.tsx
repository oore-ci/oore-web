// Installs a file on the phone it is made for. Where the page is open on
// anything else, a phone takes it from the screen.
import type { Artifact } from '@oore/client/models'
import { createSignal } from 'solid-js'
import { links } from '../data/links'
import { installFor, thisDevice } from '../data/installs'
import { nowSeconds } from '../data/time'
import { Button, Icon, Qr, Row, Sheet } from '../kit'
import { useArtifactOpen } from './screen-helpers'

export function InstallButton(props: { file: Artifact; primary?: boolean }) {
  const { openingId, open } = useArtifactOpen()
  const [showing, setShowing] = createSignal(false)
  const mine = () =>
    installFor([props.file], thisDevice(), nowSeconds()) !== undefined
  const press = () => {
    if (mine()) void open(props.file, 'install')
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
        <Icon name="install" />
        Install
      </Button>
      <Sheet
        open={showing()}
        title="Install on a phone"
        verb="Done"
        reads
        onClose={close}
        onDone={close}
      >
        <Row
          title={
            <Qr
              value={`${location.origin}${links.build(props.file.build_id)}`}
              label="Opens the build on a phone"
            />
          }
        />
      </Sheet>
    </>
  )
}
