// A small outline on 24 units. Each stands beside its word, or on a button
// whose label says it. The paths are from Hugeicons Free (MIT), so nothing is
// installed for them.
export function Drawing(props: { d: string; dots?: boolean }) {
  return (
    <svg
      class={['icon', { dots: props.dots }]}
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
    >
      <path d={props.d} />
    </svg>
  )
}
