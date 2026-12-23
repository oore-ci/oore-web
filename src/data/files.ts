// Handing text to the person: as a file, or on the clipboard.

/** Saves what is at `url`, as `name` where the server gives it no other. */
export function saveFrom(name: string, url: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
}

/** Saves `text` as a file named `name`. */
export function saveText(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  saveFrom(name, url)
  URL.revokeObjectURL(url)
}

/** Resolves true when `text` reached the clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // On a plain http address, as on an office network, there is no such
    // clipboard. The older way still works there.
    return copyByCommand(text)
  }
}

function copyByCommand(text: string): boolean {
  let copied = false
  const hand = (event: ClipboardEvent) => {
    event.clipboardData?.setData('text/plain', text)
    event.preventDefault()
    copied = true
  }
  document.addEventListener('copy', hand)
  document.execCommand('copy')
  document.removeEventListener('copy', hand)
  return copied
}

/** "812 B", "1.4 MB", "64 GB": a size in the largest unit that fits. */
export function fileSize(bytes: number): string {
  const KB = 1024
  if (bytes < KB) return `${bytes} B`
  if (bytes < KB ** 2) return `${Number((bytes / KB).toFixed(1))} KB`
  if (bytes < KB ** 3) return `${Number((bytes / KB ** 2).toFixed(1))} MB`
  return `${Number((bytes / KB ** 3).toFixed(2))} GB`
}

/** A picked file as the daemon takes uploads: its bytes in base64. */
export async function base64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  const CHUNK = 0x8000
  for (let at = 0; at < bytes.length; at += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(at, at + CHUNK))
  }
  return btoa(binary)
}
