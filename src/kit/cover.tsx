// Kit: Cover. An app as a phone shows it: one picture on one colour. How it
// is doing may sit on its corner, and never changes the picture.
import { createMemo, Show } from 'solid-js'
import { coverLook, type Art } from './cover-look'
import { State, type StateName } from './state'

export interface App {
  id: string
  name: string
}

/** Drawn in white on 64 units: shapes, and a line over them. */
interface Drawing {
  d: string
  o?: string
}

type Drawings = { [Each in Exclude<Art, 'letter'>]: Drawing }

const ART: Drawings = {
  bag: {
    d: 'M20 25h24l-2 19.5a4 4 0 0 1-4 3.5H26a4 4 0 0 1-4-3.5z',
    o: 'M26 28v-6a6 6 0 0 1 12 0v6',
  },
  card: {
    d: 'M19 20h26a4 4 0 0 1 4 4v3H15v-3a4 4 0 0 1 4-4zM15 32h34v8a4 4 0 0 1-4 4H19a4 4 0 0 1-4-4z',
  },
  grid: {
    d: 'M21 18h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3zM37 34h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3zM40 18a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM24 34a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',
  },
  code: { d: '', o: 'm26 23-9 9 9 9m12-18 9 9-9 9' },
  pin: {
    d: 'M32 15c7.5 0 13 5.5 13 12.5C45 37 32 49 32 49S19 37 19 27.5C19 20.5 24.5 15 32 15zm0 8a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  },
  truck: {
    d: 'M14 23h20a2 2 0 0 1 2 2v14H14a1 1 0 0 1-1-1V24a1 1 0 0 1 1-1zM39 28h6l6 6v5H39zM23 38a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM42 38a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z',
  },
  chat: {
    d: 'M32 17c9 0 16 5.8 16 13s-7 13-16 13c-1.7 0-3.4-.2-5-.6L18 47l1.6-7.5C17.4 37 16 33.7 16 30c0-7.2 7-13 16-13z',
  },
  heart: {
    d: 'M32 47S16 37.5 16 27a8.5 8.5 0 0 1 16-4 8.5 8.5 0 0 1 16 4c0 10.5-16 20-16 20z',
  },
  music: {
    d: 'M24 37a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM41 33a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',
    o: 'M28 43V21l17-4v22',
  },
  book: {
    d: 'M15 20c6-2 11-1.5 15.5 1.5V46C26 43 21 42.5 15 44.5zM49 20c-6-2-11-1.5-15.5 1.5V46C38 43 43 42.5 49 44.5z',
  },
  bars: {
    d: 'M18 34h7v12h-7zM28.5 26h7v20h-7zM39 18h7v28h-7z',
  },
  bolt: { d: 'M35 14 19 36h11l-2 14 17-23H33z' },
}

export function Cover(props: {
  app: App
  size?: 's' | 'l'
  /** How its newest build stands, on the corner. */
  state?: StateName
  share?: number
}) {
  const look = createMemo(() => coverLook(props.app))
  const drawn = () => {
    const { art } = look()
    return art === 'letter' ? undefined : ART[art]
  }
  return (
    <span
      class={['cover', props.size]}
      style={{
        '--c1': `var(--app-${look().hue})`,
        '--c2': `var(--app-${look().hue}-2)`,
      }}
    >
      <svg viewBox="0 0 64 64" role="img" aria-label={props.app.name}>
        <Show
          when={drawn()}
          fallback={
            <text x="32" y="44" text-anchor="middle">
              {props.app.name.trim().charAt(0).toUpperCase()}
            </text>
          }
        >
          {(art) => (
            <>
              <path fill-rule="evenodd" d={art().d} />
              <Show when={art().o}>
                {(line) => <path class="o" d={line()} />}
              </Show>
            </>
          )}
        </Show>
      </svg>
      <Show when={props.state !== 'none' && props.state}>
        {(state) => <State is={state()} share={props.share} />}
      </Show>
    </span>
  )
}
