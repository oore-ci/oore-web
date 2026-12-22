// The cover an app wears in this browser: its colour and its drawing. It
// changes as it is picked, on the page behind the sheet too.
import { ART_CHOICES, HUE_CHOICES, hueFrom, setCover } from '../data/covers'
import { coverOf, Field, Row, Sheet, type App } from '../kit'

export function AppCover(props: {
  app: App
  open: boolean
  onClose: () => void
}) {
  const look = () => coverOf(props.app.id)
  return (
    <Sheet
      open={props.open}
      title="Cover"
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
          if (hue) setCover(props.app.id, { hue })
        }}
      />
      <Field
        kind="select"
        label="Drawing"
        value={String(look().art)}
        options={ART_CHOICES}
        onChange={(id) => setCover(props.app.id, { art: Number(id) })}
      />
    </Sheet>
  )
}
