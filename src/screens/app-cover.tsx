// The icon an app wears in this browser: its colour and its picture. It
// changes as it is picked, on the page behind the sheet too.
import {
  ART_CHOICES,
  artFrom,
  HUE_CHOICES,
  hueFrom,
  setCover,
} from '../data/covers'
import { coverLook, Field, Row, Sheet, type App } from '../kit'

export function AppCover(props: {
  app: App
  open: boolean
  onClose: () => void
}) {
  const look = () => coverLook(props.app)
  return (
    <Sheet
      open={props.open}
      title="Icon"
      verb="Done"
      onClose={() => props.onClose()}
      onDone={() => props.onClose()}
    >
      <Row app={props.app} title={props.app.name} />
      <Field
        kind="select"
        label="Colour"
        value={look().hue}
        options={HUE_CHOICES}
        onChange={(id) => {
          const hue = hueFrom(id)
          if (hue) setCover(props.app, { hue })
        }}
      />
      <Field
        kind="select"
        label="Picture"
        value={look().art}
        options={ART_CHOICES}
        onChange={(id) => {
          const art = artFrom(id)
          if (art) setCover(props.app, { art })
        }}
      />
    </Sheet>
  )
}
