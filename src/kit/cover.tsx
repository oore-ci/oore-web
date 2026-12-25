// Kit: Cover. An app as a small square: its logo, or its letters in grey
// where it has none.
import { For, Show } from 'solid-js'
import { letters } from './initials'
import { logoOf, logos, loseLogo } from './logos'

export interface App {
  id: string
  name: string
}

export function Cover(props: {
  app: App
  size?: 's' | 'l'
  /** The name stands beside it, so a screen reader need not say it twice. */
  quiet?: boolean
}) {
  const logo = () => logoOf(props.app)
  return (
    <span
      class={['cover', props.size, { pic: logo() !== undefined }]}
      title={props.quiet ? undefined : props.app.name}
    >
      <Show
        when={logo()}
        fallback={
          <svg
            viewBox="0 0 64 64"
            role={props.quiet ? undefined : 'img'}
            aria-label={props.quiet ? undefined : props.app.name}
            aria-hidden={props.quiet ? 'true' : undefined}
          >
            {/* Letters that a logo is about to replace would only flicker. */}
            <Show when={logos()}>
              <text x="32" y="40.5" text-anchor="middle">
                {letters(props.app.name)}
              </text>
            </Show>
          </svg>
        }
      >
        {(address) => (
          <img
            src={address()}
            alt={props.quiet ? '' : props.app.name}
            decoding="async"
            onError={() => loseLogo(address())}
          />
        )}
      </Show>
    </span>
  )
}

const MOST = 5

/** Apps by their logos alone. Hovering one says its name. */
export function Covers(props: { apps: ReadonlyArray<App> }) {
  const rest = () => props.apps.slice(MOST)
  return (
    <span class="covers">
      <For each={props.apps.slice(0, MOST)} keyed={(app) => app.id}>
        {(app) => <Cover app={app()} />}
      </For>
      <Show when={rest().length > 0}>
        <span
          class="face more"
          title={rest()
            .map((app) => app.name)
            .join(', ')}
        >
          +{rest().length}
        </span>
      </Show>
    </span>
  )
}
