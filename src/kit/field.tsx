// Kit: Field. One labelled setting on one row. The label is the only text a
// field has; an error line appears when the daemon rejects the value. Every
// control is the UI SDK's, and the SDK's Field ties it to its label and error.
import {
  Field as Root,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@ui-sdk/solid/field'
import { Input } from '@ui-sdk/solid/input'
import {
  PasswordInput,
  PasswordInputControl,
} from '@ui-sdk/solid/password-input'
import { Switch, SwitchThumb } from '@ui-sdk/solid/switch'
import { Textarea } from '@ui-sdk/solid/textarea'
import type { JSX } from '@solidjs/web'
import { createSignal, lazy, Loading, Show } from 'solid-js'
import { useChange } from './sheet-form'
import { FEW } from './table-rows'

export interface Option<Id extends string = string> {
  id: Id
  title: string
  /** It is an app, so its icon stands before the name where they are many. */
  app?: boolean
}

interface Common {
  label: string
  error?: string
}

interface TextField extends Common {
  /** `long` takes more than one line. */
  kind: 'text' | 'code' | 'long'
  value: string
  placeholder?: string
  /** What is typed, so a phone shows the right keys and offers the right one. */
  like?: 'email' | 'emails' | 'url'
  onChange: (value: string) => void
  /** Enter answers a page that asks only this. */
  onEnter?: () => void
}

/** A day and a time on the reader's own clock: "2026-12-28T09:00", or ''. */
export interface TimeField extends Common {
  kind: 'time'
  value: string
  onChange: (value: string) => void
}

interface SecretField extends Common {
  kind: 'secret'
  value: string
  /** A value is already stored; it is never sent back to the browser. */
  stored?: boolean
  onChange: (value: string) => void
  /** Enter answers a page that asks only this. */
  onEnter?: () => void
}

export interface NumberField extends Common {
  kind: 'number'
  value: number
  unit?: string
  /** What the box says at 0 when 0 means unset, such as "No limit". */
  none?: string
  onChange: (value: number) => void
}

export interface SelectField<Id extends string = string> extends Common {
  kind: 'select'
  value: Id
  options: ReadonlyArray<Option<Id>>
  // A method, so the boxes can take any `Id`: they answer an option's own id.
  onChange(value: Id): void
}

interface ToggleField extends Common {
  kind: 'toggle'
  value: boolean
  onChange: (value: boolean) => void
}

export interface ChecksField extends Common {
  kind: 'checks'
  value: Array<string>
  options: Array<Option>
  onChange: (value: Array<string>) => void
}

export interface SearchField extends Common {
  kind: 'search'
  /** The id of the option picked, or '' before one is. */
  value: string
  placeholder?: string
  /** What the list says when nothing matches, such as "No repositories". */
  none: string
  /** The options that match what was typed. */
  find: (text: string, signal?: AbortSignal) => Promise<Array<Option>>
  onChange: (value: string) => void
}

export interface FileField extends Common {
  kind: 'file'
  value: Array<File>
  /** The endings a file may have, such as ".p12". */
  accept: string
  /** More than one file may be picked. */
  many?: boolean
  onChange: (files: Array<File>) => void
}

export type FieldProps<Id extends string = string> =
  | FileField
  | SearchField
  | TextField
  | SecretField
  | TimeField
  | NumberField
  | SelectField<Id>
  | ToggleField
  | ChecksField

const SearchBox = lazy(() => import('./search-field'))
const SelectBox = lazy(() => import('./select-field'))
const FileBox = lazy(() => import('./file-field'))
const NumberBox = lazy(() => import('./number-field'))
const ChecksBox = lazy(() => import('./checks-field'))
const PickerBox = lazy(() => import('./picker-field'))

const KEYS = { email: 'email', emails: 'email', url: 'url' } as const

function TextBox(props: { field: TextField }) {
  const change = useChange(() => props.field)
  /** Words are helped along; addresses, names of branches and ids are not. */
  const exact = () =>
    props.field.kind === 'code' || props.field.like !== undefined
  return (
    <Input
      class={['in w', { mono: props.field.kind === 'code' }]}
      spellcheck={exact() ? 'false' : undefined}
      autocapitalize={exact() ? 'none' : undefined}
      autocorrect={exact() ? 'off' : undefined}
      autocomplete={props.field.like === 'email' ? 'email' : 'off'}
      inputmode={props.field.like && KEYS[props.field.like]}
      placeholder={props.field.placeholder}
      value={props.field.value}
      onValueChange={change}
      onKeyDown={(event) => {
        if (event.key === 'Enter') props.field.onEnter?.()
      }}
    />
  )
}

function TimeBox(props: { field: TimeField }) {
  const change = useChange(() => props.field)
  return (
    <Input
      class="in w"
      type="datetime-local"
      value={props.field.value}
      onValueChange={change}
    />
  )
}

function LongBox(props: { field: TextField }) {
  const change = useChange(() => props.field)
  return (
    <Textarea
      class="in w long"
      rows={5}
      placeholder={props.field.placeholder}
      value={props.field.value}
      onValueChange={change}
    />
  )
}

function SecretBox(props: { field: SecretField }) {
  const change = useChange(() => props.field)
  return (
    <PasswordInput
      class="hold"
      autoComplete="off"
      value={props.field.value}
      onValueChange={change}
    >
      <PasswordInputControl
        class="in w mono"
        placeholder={props.field.stored ? '••••••••' : undefined}
        onKeyDown={(event) => {
          if (event.key === 'Enter') props.field.onEnter?.()
        }}
      />
    </PasswordInput>
  )
}

function Flip(props: { field: ToggleField }) {
  return (
    <Switch
      checked={props.field.value}
      onCheckedChange={(next) => props.field.onChange(next)}
    >
      <SwitchThumb />
    </Switch>
  )
}

function control(
  field: FieldProps,
  refuse: (says: string | undefined) => void,
): JSX.Element {
  switch (field.kind) {
    case 'text':
    case 'code':
      return <TextBox field={field} />
    case 'long':
      return <LongBox field={field} />
    case 'secret':
      return <SecretBox field={field} />
    case 'time':
      return <TimeBox field={field} />
    case 'number':
      return (
        <Loading fallback={<Input class="in num" disabled />}>
          <NumberBox field={field} onRefuse={refuse} />
        </Loading>
      )
    case 'select':
      return (
        <Loading fallback={<Input class="in w" disabled />}>
          <Show
            when={field.options.length > FEW}
            fallback={<SelectBox field={field} />}
          >
            <PickerBox field={field} />
          </Show>
        </Loading>
      )
    case 'file':
      return (
        <Loading fallback={<Input class="in w" disabled />}>
          <FileBox field={field} />
        </Loading>
      )
    case 'search':
      return (
        <Loading fallback={<Input class="in w" disabled />}>
          <SearchBox field={field} />
        </Loading>
      )
    case 'toggle':
      return <Flip field={field} />
    case 'checks':
      return (
        <Loading fallback={<Input class="in w" disabled />}>
          <Show
            when={field.options.length > FEW}
            fallback={<ChecksBox field={field} />}
          >
            <PickerBox field={field} />
          </Show>
        </Loading>
      )
  }
}

/** Checks wrap beside their label; a long list stacks under it and scrolls. */
const LONG = 6

/** Many boxes under one name are a set. Past a dozen they are one box. */
const isSet = (field: FieldProps): field is ChecksField =>
  field.kind === 'checks' && field.options.length <= FEW

function rowClass(field: FieldProps): string {
  if (!isSet(field)) return 'row set'
  return field.options.length > LONG ? 'row set cks long' : 'row set cks'
}

function Problem(props: { error?: string }) {
  return (
    <Show when={props.error}>
      <FieldError class="err bad" match>
        {props.error}
      </FieldError>
    </Show>
  )
}

export function Field<Id extends string = string>(props: FieldProps<Id>) {
  /** What the box itself would not take, until something it takes is typed. */
  const [refused, setRefused] = createSignal<string>()
  const problem = () => props.error ?? refused()
  return (
    <Show
      when={!isSet(props)}
      fallback={
        <FieldSet
          class={rowClass(props)}
          render={(set) => <div {...set} role="group" />}
        >
          <FieldLegend class="cell" render={(legend) => <div {...legend} />}>
            {props.label}
          </FieldLegend>
          <div class="r">{control(props, setRefused)}</div>
          <Problem error={problem()} />
        </FieldSet>
      }
    >
      <Root class={rowClass(props)} invalid={problem() ? true : undefined}>
        <FieldLabel class="cell">{props.label}</FieldLabel>
        <div class="r">{control(props, setRefused)}</div>
        <Problem error={problem()} />
      </Root>
    </Show>
  )
}
