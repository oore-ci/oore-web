// The picture each app wears. The shell fills it (`data/logos.ts`); a Cover
// reads it, so an app looks the same wherever it is named.
import { createSignal } from 'solid-js'

/** By app: the address of its picture. */
type Logos = ReadonlyMap<string, string>

const [source, setSource] = createSignal<{ read: () => Logos | undefined }>()

/** Tells every Cover where to read the logos from. */
export const readLogosFrom = (read: () => Logos | undefined) =>
  setSource({ read })

/** Not there until the daemon answered. */
export const logos = (): Logos | undefined => source()?.read()

const [lost, setLost] = createSignal<ReadonlySet<string>>(new Set())

/** A picture that does not load gives way to the app's letters. */
export function loseLogo(address: string): void {
  setLost((now) => new Set(now).add(address))
}

export function logoOf(app: { id: string }): string | undefined {
  const address = logos()?.get(app.id)
  return address && !lost().has(address) ? address : undefined
}
