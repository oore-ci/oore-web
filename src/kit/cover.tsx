// Kit: Cover. An app as a small square: its logo, or its letters in grey
// where it has none.
import { Show } from 'solid-js'
import { letters } from './initials'
import { logoOf, logos, loseLogo } from './logos'

export interface App {
  id: string
  name: string
}

export function Cover(props: { app: App; size?: 's' | 'l' }) {
  const logo = () => logoOf(props.app)
  return (
    <span class={['cover', props.size, { pic: logo() !== undefined }]}>
      <Show
        when={logo()}
        fallback={
          <svg viewBox="0 0 64 64" role="img" aria-label={props.app.name}>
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
            alt={props.app.name}
            decoding="async"
            onError={() => loseLogo(address())}
          />
        )}
      </Show>
    </span>
  )
}
