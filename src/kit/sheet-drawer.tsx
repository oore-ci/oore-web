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
import { createMemo, createSignal, onSettled, Show } from 'solid-js'
import { Button } from './button'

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
  const side = createMemo(() => {
    void props.open
    return matchesSheet() ? 'bottom' : 'right'
  })
  return (
    <Drawer
      open={props.open && here()}
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
      side={side()}
    >
      <DrawerBackdrop />
      <DrawerContent>
        <form
          class="drawer"
          onSubmit={(event) => {
            event.preventDefault()
            props.onDone()
          }}
        >
          <DrawerTitle>{props.title}</DrawerTitle>
          <div class="drawer-body">{props.children}</div>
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
