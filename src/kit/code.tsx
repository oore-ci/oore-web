// Kit: code. What people run or paste elsewhere is drawn as code, in a box
// with a clipboard at its end.
import { createMemo, createSignal, For, onCleanup, Show } from 'solid-js'
import { codeParts } from '../data/explanation'
import { copyText } from '../data/files'
import { Button } from './button'
import { tokensOf, type Lang } from './code-tokens'
import { Icon } from './icon'
import { useOverlays } from './overlays'

/** They mean nothing about a state, though two of them are borrowed. */
const INKS = {
  name: 'var(--code-name)',
  flag: 'var(--run)',
  text: 'var(--ok)',
  mark: 'var(--mute)',
}

/** The text in the colours of its language. */
export function Tokens(props: { text: string; lang?: Lang }) {
  const tokens = createMemo(() => tokensOf(props.text, props.lang))
  return (
    <For each={tokens()} keyed={false}>
      {(token) => (
        <Show when={token().is} fallback={token().text}>
          {(is) => <span style={{ color: INKS[is()] }}>{token().text}</span>}
        </Show>
      )}
    </For>
  )
}

/** A sentence, with what sat between backticks drawn as code. */
export function Coded(props: { text: string }) {
  return (
    <For each={codeParts(props.text)} keyed={false}>
      {(part) => (
        <Show when={part().code} fallback={part().text}>
          <code class="mono code">{part().text}</code>
        </Show>
      )}
    </For>
  )
}

/** "Redirect URI" in a sentence is "redirect URI", and "URL" stays "URL". */
const within = (label: string) =>
  label.replace(/^[A-Z](?=[a-z-])/, (first) => first.toLowerCase())

/** Copies, and signs it where the press was. */
function CopyButton(props: { value: string; label: string }) {
  const overlays = useOverlays()
  const [copied, setCopied] = createSignal(false)
  let back: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => clearTimeout(back))
  // The answer stands where the press was; only a refusal needs the toast.
  const copy = async () => {
    if (!(await copyText(props.value))) {
      overlays.notify(`Could not copy ${within(props.label)}`)
      return
    }
    setCopied(true)
    clearTimeout(back)
    back = setTimeout(() => setCopied(false), 1500)
  }
  return (
    <>
      <Button
        quiet
        label={`Copy ${within(props.label)}`}
        onClick={() => void copy()}
      >
        <Icon name={copied() ? 'check' : 'clipboard'} />
      </Button>
      <span class="sr" role="status">
        {copied() ? 'Copied' : ''}
      </span>
    </>
  )
}

interface Copied {
  value: string
  /** What it is, for the button: "Copy redirect URI". */
  label: string
  /** An address is known by its start; this is for the rest. */
  lang?: Lang
}

/**
 * A line to run or paste, across its section. There the card is its box.
 */
export function Command(props: Copied) {
  return (
    <div class="codebox" role="group" aria-label={props.label}>
      <pre class={['mono', { sh: props.lang === 'sh' }]}>
        <Tokens text={props.value} lang={props.lang} />
      </pre>
      <CopyButton value={props.value} label={props.label} />
    </div>
  )
}

/** A value people paste elsewhere, at the end of a row. */
export function Copy(props: Copied) {
  return (
    <span class="codebox copy">
      <code class={['mono', { sh: props.lang === 'sh' }]}>
        <Tokens text={props.value} lang={props.lang} />
      </code>
      <CopyButton value={props.value} label={props.label} />
    </span>
  )
}
