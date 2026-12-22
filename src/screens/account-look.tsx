// How this browser shows Oore. Nothing here reaches the daemon.
import {
  ACCENT_CHOICES,
  accentFrom,
  DENSITY_CHOICES,
  look,
  setLook,
  setTheme,
  SIDE_CHOICES,
  sideLists,
  theme,
  THEME_CHOICES,
  themeFrom,
  TIME_CHOICES,
} from '../data/look'
import { Field, Section, useOverlays } from '../kit'

export function AccountLook() {
  const overlays = useOverlays()
  const tell = async (on: boolean) => {
    if (on) {
      const allowed =
        'Notification' in window &&
        (await Notification.requestPermission()) === 'granted'
      if (!allowed) {
        overlays.notify('This browser blocks notifications')
        return
      }
    }
    setLook({ tells: on })
  }
  return (
    <Section title="This browser">
      <Field
        kind="select"
        label="Theme"
        value={theme()}
        options={THEME_CHOICES}
        onChange={(id) => setTheme(themeFrom(id))}
      />
      <Field
        kind="select"
        label="Accent"
        value={look().accent}
        options={ACCENT_CHOICES}
        onChange={(id) => setLook({ accent: accentFrom(id) })}
      />
      <Field
        kind="select"
        label="Rows"
        value={look().density}
        options={DENSITY_CHOICES}
        onChange={(id) =>
          setLook({ density: id === 'compact' ? 'compact' : 'comfortable' })
        }
      />
      <Field
        kind="select"
        label="Times"
        value={look().times}
        options={TIME_CHOICES}
        onChange={(id) =>
          setLook({ times: id === 'clock' ? 'clock' : 'relative' })
        }
      />
      <Field
        kind="checks"
        label="Sidebar"
        value={sideLists()}
        options={SIDE_CHOICES}
        onChange={(ids) =>
          setLook({
            apps: ids.includes('apps'),
            machines: ids.includes('machines'),
          })
        }
      />
      <Field
        kind="toggle"
        label="Single-key shortcuts"
        value={look().keys}
        onChange={(keys) => setLook({ keys })}
      />
      <Field
        kind="toggle"
        label="Tell me when my builds finish"
        value={look().tells}
        onChange={(on) => void tell(on)}
      />
    </Section>
  )
}
