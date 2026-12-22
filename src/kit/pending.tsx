/** What a page shows while its first answer is on the way. */
export function Pending() {
  return (
    <div class="page" aria-busy="true">
      <div class="strip" />
      <div class="waits">
        <div class="skeleton title" />
        <div class="skeleton" />
        <div class="skeleton" />
        <div class="skeleton" />
      </div>
    </div>
  )
}
