// Keeps the screen on while the office wall is open. A browser lets go of
// the lock whenever the page is hidden, so it is asked for again.
export function stayAwake(): () => void {
  let lock: WakeLockSentinel | undefined
  let left = false
  const hold = async () => {
    if (left || document.hidden || !('wakeLock' in navigator)) return
    try {
      const got = await navigator.wakeLock.request('screen')
      if (left) void got.release()
      else lock = got
    } catch {
      // Low battery or a browser that says no: the screen may dim.
    }
  }
  const again = () => void hold()
  document.addEventListener('visibilitychange', again)
  again()
  return () => {
    left = true
    document.removeEventListener('visibilitychange', again)
    void lock?.release()
  }
}
