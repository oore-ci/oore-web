// Loaded on first use: the toast stack and the confirm dialog.
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  createConfirm,
} from '@ui-sdk/solid/alert-dialog'
import { createOverlays, OverlayHost } from '@ui-sdk/solid/overlays'
import { Popover, PopoverContent } from '@ui-sdk/solid/popover'
import { createToaster, Toast, ToastTitle } from '@ui-sdk/solid/toast'
import { useLocation } from '@solidjs/router'
import { createEffect, createSignal, onSettled } from 'solid-js'
import { Button } from './button'
import { Icon } from './icon'
import type { Ask, Overlays } from './overlays'
import { State } from './state'

export default function Host(props: { onReady: (api: Overlays) => void }) {
  const overlays = createOverlays()
  const toast = createToaster({ overlays })
  const confirm = createConfirm<Ask>({ overlays })
  const [failure, setFailure] = createSignal<{ line: string; at: Element }>()
  const fail = (line: string, at?: Element | null) => {
    // What was pressed may be gone, or the page may have been left.
    const button = at?.isConnected ? at : document.activeElement
    if (!button || button === document.body) return void toast(line)
    setFailure({ line, at: button })
  }
  // Pressing the same again is the next try.
  createEffect(failure, (now) => {
    if (!now) return undefined
    const gone = () => setFailure(undefined)
    now.at.addEventListener('click', gone, { once: true })
    return () => now.at.removeEventListener('click', gone)
  })
  // A question about one page never stays up over another.
  const location = useLocation()
  createEffect(
    () => location.pathname,
    () => {
      confirm.controller.close()
      setFailure(undefined)
    },
  )
  // Questions queue. The second press of a double click would ask again, and
  // do the same again, so what is asked over an open question is not done.
  let asking = false
  const askOnce = async (ask: Ask) => {
    if (asking) return false
    asking = true
    try {
      return await confirm(ask)
    } finally {
      asking = false
    }
  }
  onSettled(() => {
    props.onReady({
      notify: (line) => void toast(line),
      fail,
      confirm: askOnce,
    })
  })
  return (
    <>
      <OverlayHost
        overlays={overlays}
        toast={{
          children: () => (
            <Toast>
              <ToastTitle />
            </Toast>
          ),
        }}
      />
      <Popover open={failure() !== undefined}>
        <PopoverContent
          class="needs"
          role="alert"
          anchor={failure()?.at}
          align="end"
          sideOffset={8}
          initialFocus="none"
          finalFocus="none"
        >
          <div class="todo">
            <State is="bad" />
            <span>{failure()?.line}</span>
            <Button quiet label="Close" onClick={() => setFailure(undefined)}>
              <Icon name="close" />
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <AlertDialog controller={confirm.controller}>
        <AlertDialogBackdrop />
        <AlertDialogContent<Ask>>
          {(state) => (
            <>
              <AlertDialogTitle>{state.payload?.title}</AlertDialogTitle>
              <AlertDialogDescription>
                {state.payload?.consequence}
              </AlertDialogDescription>
              <div class="acts">
                <AlertDialogClose class="btn">
                  {state.payload?.keep ?? 'Cancel'}
                </AlertDialogClose>
                <AlertDialogClose
                  class={['btn pri', { danger: state.payload?.danger }]}
                  value="confirm"
                >
                  {state.payload?.verb}
                </AlertDialogClose>
              </div>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
