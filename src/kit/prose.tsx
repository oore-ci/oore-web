// Kit: Prose. What people wrote for other people, such as release notes.
// Headings, lists, paragraphs and `code` are drawn; any other marks stay as typed.
import { createMemo, For, Match, Switch } from 'solid-js'
import { Coded } from './code'

interface Block {
  is: 'head' | 'list' | 'text'
  lines: Array<string>
}

const HEAD = /^#{1,6}\s+/
const ITEM = /^\s*[-*•]\s+/

/** The blocks of a text: a list item or a line joins the block it follows. */
export function blocksOf(text: string): Array<Block> {
  const blocks: Array<Block> = []
  let open: Block | undefined
  for (const line of text.split('\n')) {
    if (!line.trim()) {
      open = undefined
      continue
    }
    const is = HEAD.test(line) ? 'head' : ITEM.test(line) ? 'list' : 'text'
    const words = line.replace(is === 'head' ? HEAD : ITEM, '').trim()
    if (open?.is === is && is !== 'head') open.lines.push(words)
    else {
      open = { is, lines: [words] }
      blocks.push(open)
    }
  }
  return blocks
}

export function Prose(props: { text: string }) {
  const blocks = createMemo(() => blocksOf(props.text))
  return (
    <div class="prose">
      <For each={blocks()} keyed={false}>
        {(block) => (
          <Switch
            fallback={
              <p>
                <For each={block().lines} keyed={false}>
                  {(line, index) => (
                    <>
                      {index > 0 && <br />}
                      <Coded text={line()} />
                    </>
                  )}
                </For>
              </p>
            }
          >
            <Match when={block().is === 'head'}>
              <h3>
                <Coded text={block().lines[0]} />
              </h3>
            </Match>
            <Match when={block().is === 'list'}>
              <ul>
                <For each={block().lines} keyed={false}>
                  {(line) => (
                    <li>
                      <Coded text={line()} />
                    </li>
                  )}
                </For>
              </ul>
            </Match>
          </Switch>
        )}
      </For>
    </div>
  )
}

/** A picture somebody sent, small; it opens at its own size. */
export function Shot(props: { src: string; label: string }) {
  return (
    <a class="shot" href={props.src} target="_blank" rel="noreferrer">
      <img src={props.src} alt={props.label} />
    </a>
  )
}
