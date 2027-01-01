// Loaded on first use: the drawer backing every Sheet.
import { matchesSheet } from '@ui-sdk/core'
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
} from '@ui-sdk/solid/drawer'
import type { JSX } from '@solidjs/web'
import { useBeforeLeave } from '@solidjs/router'
import {
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  Show,
} from 'solid-js'
import { Button } from './button'
import { useOverlays } from './overlays'
import { changes, SheetForm } from './sheet-form'

/** How long a field may take to arrive and still get the cursor. */
const ARRIVES_MS = 1500
const CONTROL = 'input, textarea, button, [tabindex="0"]'

export default function SheetDrawer(props: {
  open: boolean
  title: string
  verb: string
  pending?: boolean
  reads?: boolean
  leave?: string
  error?: string
  onClose: () => void
  onDone: () => void
  children: JSX.Element
}) {
  // A drawer that is born open does not slide in: it opens once it is here.
  const [here, setHere] = createSignal(false)
  onSettled(() => {
    setHere(true)
  })
  const overlays = useOverlays()
  const typed = changes()
  let form: HTMLFormElement | undefined
  let sent = false
  /** What was typed is not thrown away without a word. */
  const mayGo = () =>
    overlays.confirm({
      title: 'Discard what you typed?',
      consequence: 'Nothing in this form was saved.',
      verb: 'Discard',
      keep: 'Keep editing',
      danger: true,
    })
  const holds = () => props.open && typed.any()
  useBeforeLeave((leaving) => {
    if (!holds() || sent || leaving.defaultPrevented) return
    leaving.preventDefault()
    void mayGo().then((yes) => {
      if (yes) leaving.retry(true)
    })
  })
  // What was refused is still here to be lost. Sending it again takes the
  // refusal away, which says nothing about the answer.
  createEffect(
    () => props.error,
    (refused) => {
      if (refused) sent = false
    },
  )
  // The cursor starts in the first field, also when that one lands late. The
  // drawer goes first: it notes where the focus was, to give it back there.
  const aim = () => {
    let waits = true
    const patience = setTimeout(() => (waits = false), ARRIVES_MS)
    const reach = () => {
      if (!waits) return
      const first = form?.querySelector<HTMLInputElement>(
        `.drawer-body :is(${CONTROL})`,
      )
      const at = document.activeElement
      const free = form?.contains(at) === false
      if (free && first && !first.disabled) {
        first.focus({ preventScroll: true })
        if (first.value) first.select?.()
      }
      if (!form || free || at === first) {
        requestAnimationFrame(reach)
      }
    }
    requestAnimationFrame(reach)
    return () => {
      waits = false
      clearTimeout(patience)
    }
  }
  // A memo: `open` is often read off the draft, which changes as one types.
  const opened = createMemo(() => props.open && here())
  createEffect(opened, (open) => {
    if (!open) return undefined
    sent = false
    typed.forget()
    const rest = props.reads ? undefined : aim()
    const stay = (event: BeforeUnloadEvent) => {
      if (holds() && !sent) event.preventDefault()
    }
    addEventListener('beforeunload', stay)
    return () => {
      rest?.()
      removeEventListener('beforeunload', stay)
    }
  })
  const side = createMemo(() => {
    void props.open
    return matchesSheet() ? 'bottom' : 'right'
  })
  const watched: SheetForm = {
    typed: (field, before, next) => {
      sent = false
      typed.typed(field, before, next)
    },
  }
  return (
    <Drawer
      open={opened()}
      onOpenChange={(open, details) => {
        if (open) return
        if (!holds()) {
          props.onClose()
          return
        }
        details.cancel()
        void mayGo().then((yes) => {
          if (yes) props.onClose()
        })
      }}
      side={side()}
    >
      <DrawerBackdrop />
      <DrawerContent initialFocus={props.reads ? 'auto' : 'content'}>
        <form
          ref={(element) => (form = element)}
          class="drawer"
          onSubmit={(event) => {
            event.preventDefault()
            sent = true
            props.onDone()
            // A refusal stands at its field, and so does the cursor.
            setTimeout(() => {
              const refused = form?.querySelector<HTMLElement>(
                `.row:has(> .err) :is(${CONTROL})`,
              )
              if (!refused) return
              sent = false
              refused.focus()
            })
          }}
        >
          <DrawerTitle>{props.title}</DrawerTitle>
          <div class="drawer-body">
            <SheetForm value={watched}>{props.children}</SheetForm>
          </div>
          <Show when={props.error}>
            <div class="err bad" role="alert">
              {props.error}
            </div>
          </Show>
          <div class="acts">
            <Show when={!props.reads}>
              <DrawerClose class="btn">{props.leave ?? 'Cancel'}</DrawerClose>
            </Show>
            <Button primary submit pending={props.pending}>
              {props.verb}
            </Button>
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  )
}
