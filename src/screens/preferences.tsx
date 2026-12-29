// How this browser shows Oore. Nothing here reaches the daemon.
import { openKeys } from '../data/find-open'
import { look, setLook, setTheme, theme, themeFrom } from '../data/look'
import {
  ACCENT_CHOICES,
  accentFrom,
  DENSITY_CHOICES,
  SIDE_CHOICES,
  THEME_CHOICES,
  TIME_CHOICES,
} from '../data/look-choices'
import { isTester } from '../data/permissions'
import { session } from '../data/session'
import { switchInstance } from '../data/session-edit'
import { For, Show } from 'solid-js'
import { Field, Page, Row, Section, Views } from '../kit'
import { useOtherOores } from './other-oores'

export default function Preferences() {
  const oores = useOtherOores(switchInstance)
  return (
    <Page title="Preferences" meta="Only in this browser" menu={[oores.item]}>
      <Section title="Appearance">
        <Row title="Theme">
          <Views
            label="Theme"
            value={theme()}
            options={THEME_CHOICES}
            onChange={(id) => setTheme(themeFrom(id))}
          />
        </Row>
        <Row title="Accent">
          <Views
            label="Accent"
            value={look().accent}
            options={ACCENT_CHOICES}
            onChange={(id) => setLook({ accent: accentFrom(id) })}
          />
        </Row>
        <Row title="Rows">
          <Views
            label="Rows"
            value={look().density}
            options={DENSITY_CHOICES}
            onChange={(id) =>
              setLook({ density: id === 'compact' ? 'compact' : 'comfortable' })
            }
          />
        </Row>
        <Row title="Times">
          <Views
            label="Times"
            value={look().times}
            options={TIME_CHOICES}
            onChange={(id) =>
              setLook({ times: id === 'clock' ? 'clock' : 'relative' })
            }
          />
        </Row>
      </Section>
      <Show when={!isTester(session().role)}>
        <Section title="Sidebar">
          <For each={SIDE_CHOICES} keyed={(list) => list.id}>
            {(list) => (
              <Field
                kind="toggle"
                label={list().title}
                value={look()[list().id]}
                onChange={(on) => setLook({ [list().id]: on })}
              />
            )}
          </For>
        </Section>
      </Show>
      <Section
        title="Keyboard"
        action={{ verb: 'Show shortcuts', onAct: openKeys }}
      >
        <Field
          kind="toggle"
          label="Single-key shortcuts"
          value={look().keys}
          onChange={(keys) => setLook({ keys })}
        />
      </Section>
      <oores.Rows />
      <oores.Sheet />
    </Page>
  )
}
