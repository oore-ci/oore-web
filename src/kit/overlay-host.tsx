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
import { createToaster, Toast, ToastTitle } from '@ui-sdk/solid/toast'
import { useLocation } from '@solidjs/router'
import { createEffect, onSettled } from 'solid-js'
import type { Ask, Overlays } from './overlays'

export default function Host(props: { onReady: (api: Overlays) => void }) {
  const overlays = createOverlays()
  const toast = createToaster({ overlays })
  const confirm = createConfirm<Ask>({ overlays })
  // A question about one page never stays up over another.
  const location = useLocation()
  createEffect(
    () => location.pathname,
    () => {
      confirm.controller.close()
    },
  )
  onSettled(() => {
    props.onReady({
      notify: (line) => void toast(line),
      confirm: (ask) => confirm(ask),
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
