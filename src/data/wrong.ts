/** The one field that stops a form, and what to do about it. */
export type Wrong<Edit> = readonly [field: keyof Edit & string, says: string]
