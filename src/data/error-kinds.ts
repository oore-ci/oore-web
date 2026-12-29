// Which of an app's errors a list shows. Some teams report every error as a
// crash and others almost none, so whoever reads the list picks.

export type ErrorKind = 'crash' | 'anr' | 'non_fatal'

const KINDS: ReadonlyArray<{ id: ErrorKind; title: string }> = [
  { id: 'crash', title: 'Crashes' },
  { id: 'anr', title: 'ANRs' },
  { id: 'non_fatal', title: 'Non-fatals' },
]
/** An app can have so many caught errors that nobody finds its crashes. */
const AT_FIRST: ReadonlyArray<ErrorKind> = ['crash', 'anr']

/** Crashlytics may name one that is not known here: it counts as a crash. */
export const errorKind = (kind: string): ErrorKind =>
  KINDS.find(({ id }) => id === kind)?.id ?? 'crash'

const NAMES = { crash: 'Crash', anr: 'ANR', non_fatal: 'Non-fatal' }
export const kindName = (kind: ErrorKind): string => NAMES[kind]

/** The kinds there are, each with how many. */
export function kindChoices(
  all: ReadonlyArray<{ kind: ErrorKind }>,
): Array<{ id: ErrorKind; title: string }> {
  return KINDS.flatMap(({ id, title }) => {
    const count = all.filter(({ kind }) => kind === id).length
    return count > 0 ? [{ id, title: `${title} ${count}` }] : []
  })
}

/** What is shown of the kinds there are. Nothing picked shows all of them. */
export function shownKinds(
  picked: ReadonlyArray<ErrorKind>,
  there: ReadonlyArray<ErrorKind>,
): Array<ErrorKind> {
  const both = there.filter((kind) => picked.includes(kind))
  return both.length > 0 ? both : [...there]
}

/** The choice after `kind` is pressed. One that is not there now is kept. */
export function flipped(
  picked: ReadonlyArray<ErrorKind>,
  there: ReadonlyArray<ErrorKind>,
  kind: ErrorKind,
): Array<ErrorKind> {
  const shown = shownKinds(picked, there)
  const away = picked.filter((each) => !there.includes(each))
  return shown.includes(kind)
    ? [...away, ...shown.filter((each) => each !== kind)]
    : [...away, ...shown, kind]
}

export function pickedFrom(text: string | null): ReadonlyArray<ErrorKind> {
  if (text === null) return AT_FIRST
  const names = text.split(',')
  return KINDS.flatMap(({ id }) => (names.includes(id) ? [id] : []))
}
