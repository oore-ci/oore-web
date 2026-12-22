// What stands where an open thing could not be loaded. Asking again is the
// shell's to do, so the shell hands over how.
import type { Component } from 'solid-js'
import { createContext } from 'solid-js'

export const Failing =
  createContext<Component<{ cause: unknown; onRetry: () => void }>>()
