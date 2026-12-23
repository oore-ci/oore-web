import { Show } from 'solid-js'

/** Settings that are filled in, and lists that are tables. */
const FORMS = /^\/(?:account|settings\/(?:general|artifacts|updates))$/
const TABLES = /^\/(?:apps|builds|settings\/.*)$/

/**
 * What a page shows while its first answer is on the way: its heading, and
 * the shape of what comes, where it will stand.
 */
export function Pending(props: { path?: string }) {
  const kind = () => {
    const path = props.path ?? ''
    return path === '/'
      ? 'home'
      : FORMS.test(path)
        ? 'form'
        : TABLES.test(path)
          ? 'table'
          : 'cards'
  }
  return (
    <div class="page" aria-busy="true">
      <div class="skeleton title" />
      <div class={['waits', kind()]}>
        <i />
        <i />
        <i />
        <i />
        <Show when={kind() === 'home'}>
          <i />
          <i />
          <i />
          <i />
        </Show>
      </div>
    </div>
  )
}
