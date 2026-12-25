/** What there is to say of the parts: "2.4.0 · 18 MB". */
export const joinMeta = (
  ...parts: Array<string | number | false | null | undefined>
): string => parts.filter(Boolean).join(' · ')

/** What was typed as a list: "release, gpu". */
export const wordsIn = (text: string): Array<string> =>
  text.split(/[\s,]+/).filter(Boolean)

/** "certificate expired" as the start of a sentence. */
export const sentence = (text: string): string =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/** "1 build", "3 builds". */
export const counted = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`
