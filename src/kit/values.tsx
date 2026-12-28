// Kit: values. What may sit inside a row or a cell besides plain text.
import type { JSX } from '@solidjs/web'
import {
  children,
  createMemo,
  createSignal,
  Errored,
  For,
  Loading,
  onCleanup,
  Show,
} from 'solid-js'
import { copyText } from '../data/files'
import { Button } from './button'
import { Cover, type App } from './cover'
import { Icon } from './icon'
import { useOverlays } from './overlays'

/** Text for something that failed. The only red text a screen can write. */
export function Bad(props: { children: JSX.Element }) {
  return <span class="bad">{props.children}</span>
}

/** Identifiers, paths, hashes and versions. */
export function Mono(props: { children: JSX.Element }) {
  return <span class="mono">{props.children}</span>
}

/**
 * Where something is, with the app it is in. The end of a long place says
 * the most, so it is cut at its front; on a phone the app has its own line.
 */
export function Place(props: { of?: string; at: string }) {
  return (
    <span class="place">
      <Show when={props.of}>
        <span>{props.of}</span>
      </Show>
      <span class="mono">
        <bdi>{props.at}</bdi>
      </span>
    </span>
  )
}

/** What is on its way: a word of a cell, or a card's lines of text. */
export function Coming(props: { lines?: number }) {
  return (
    <span
      class={['coming', { many: props.lines !== undefined }]}
      role="img"
      aria-label="Loading"
    >
      <For each={Array.from({ length: props.lines ?? 1 })} keyed={false}>
        {() => <span class="skeleton" />}
      </For>
    </span>
  )
}

/** One word about a row that is not its state: a role, a store, "Private". */
export function Chip(props: { bad?: boolean; children: JSX.Element }) {
  return <span class={['chip', { bad: props.bad }]}>{props.children}</span>
}

/** Two lines in one cell: what it is, and what else is known. */
export function Lines(props: {
  sub?: JSX.Element
  /** A Strip beside both lines. */
  drawing?: JSX.Element
  /**
   * What the cell says in place of `sub` where the table keeps few columns:
   * a word beside the first line, and the lines under it.
   */
  phone?: { beside?: string; under: ReadonlyArray<JSX.Element> }
  /** What a column said that goes before the table is as small as a phone's. */
  tight?: JSX.Element
  /** It speaks for the next column too, which stays empty. */
  across?: boolean
  /** There is no value; it says why. */
  quiet?: boolean
  children: JSX.Element
}) {
  const sub = children(() => props.sub)
  const drawing = children(() => props.drawing)
  const drawn = () => drawing.toArray().some(Boolean)
  const under = createMemo(() => (props.phone?.under ?? []).filter(Boolean))
  return (
    <span
      class={[
        'lines2',
        { across: props.across, m: props.quiet, drawn: drawn() },
      ]}
    >
      <span>
        {props.children}
        <Show when={props.phone?.beside}>
          {(beside) => <span class="ns"> {beside()}</span>}
        </Show>
      </span>
      <Show when={sub.toArray().some(Boolean)}>
        <span class={['m', { hs: props.phone !== undefined }]}>{sub()}</span>
      </Show>
      <Show when={props.tight}>
        <span class="m tight">{props.tight}</span>
      </Show>
      <For each={under()} keyed={false}>
        {(line) => <span class="m ns">{line()}</span>}
      </For>
      {drawing()}
    </span>
  )
}

/** What a value was and what it became. */
export function Turn(props: { from: string; to: string }) {
  return (
    <span class="turn">
      <Chip>{props.from}</Chip>
      <Icon name="right" />
      <Chip>{props.to}</Chip>
    </span>
  )
}

export interface Said {
  text: string
  strong?: boolean
  app?: App
  /** What is left to say once the cover beside it says the app. */
  short?: string
}

/** What somebody did, with its names standing out. */
export function Sentence(props: { parts: ReadonlyArray<Said> }) {
  return (
    <For each={props.parts} keyed={false}>
      {(part) => (
        <Show when={part().strong} fallback={part().short ?? part().text}>
          <b class="thing">
            <Show when={part().app}>
              {(app) => <Cover app={app()} size="s" />}
            </Show>
            {part().short ?? part().text}
          </b>
        </Show>
      )}
    </For>
  )
}

/** Copies, and says so where the press was. */
function CopyButton(props: { value: string; label: string }) {
  const overlays = useOverlays()
  const [copied, setCopied] = createSignal(false)
  let back: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => clearTimeout(back))
  // The answer stands where the press was; only a refusal needs the toast.
  const copy = async () => {
    if (!(await copyText(props.value))) {
      overlays.notify(`Could not copy ${props.label.toLowerCase()}`)
      return
    }
    setCopied(true)
    clearTimeout(back)
    back = setTimeout(() => setCopied(false), 1500)
  }
  return (
    <Button quiet onClick={() => void copy()}>
      <span aria-live="polite">{copied() ? 'Copied' : 'Copy'}</span>
    </Button>
  )
}

/** A value people paste elsewhere: shown in mono with a copy button. */
export function Copy(props: { value: string; label: string }) {
  return (
    <span class="copy">
      <span class="mono">{props.value}</span>
      <CopyButton value={props.value} label={props.label} />
    </span>
  )
}

/** A line to run or paste, across its section. */
export function Command(props: { value: string; label: string }) {
  return (
    <div class="command" role="group" aria-label={props.label}>
      <pre>{props.value}</pre>
      <CopyButton value={props.value} label={props.label} />
    </div>
  )
}

interface Drawn {
  size: number
  path: string
}

/** The dark squares of a code as one path, one unit a square. */
async function draw(value: string): Promise<Drawn> {
  // Only pages that show a code pay for drawing one.
  const { encode } = await import('uqr')
  const { data, size } = encode(value, { border: 2, ecc: 'M' })
  const path = data
    .flatMap((row, y) =>
      row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : [])),
    )
    .join('')
  return { size, path }
}

/**
 * A code a phone's camera opens. Dark on white whatever the theme, which
 * is what cameras read best.
 */
export function Qr(props: { value: string; label: string }) {
  const drawn = createMemo(() => draw(props.value))
  return (
    <Errored fallback={() => undefined}>
      <Loading>
        <svg
          class="qr"
          role="img"
          aria-label={props.label}
          viewBox={`0 0 ${drawn().size} ${drawn().size}`}
        >
          <path d={drawn().path} />
        </svg>
      </Loading>
    </Errored>
  )
}
