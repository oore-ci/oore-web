// Small drawings for the frame and for a few buttons. Each stands beside its
// word, or on a button whose label says it.
const PATHS = {
  search: 'M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Zm4.5-1L17 17',
  down: 'm6 8 4 4 4-4',
  up: 'm6 12 4-4 4 4',
  left: 'm12 6-4 4 4 4',
  right: 'm8 6 4 4-4 4',
  home: 'M4 9.5 10 4l6 5.5V16h-4v-4H8v4H4z',
  builds: 'M4 5h12M4 10h12M4 15h8',
  releases:
    'M10 16.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm0-3.5V7m0 0L7.5 9.5M10 7l2.5 2.5',
  approvals: 'M10 3.5 16.5 10 10 16.5 3.5 10z',
  more: 'M4.5 10h.01M10 10h.01M15.5 10h.01',
  play: 'M7 5v10l8-5z',
} as const

export type IconName = keyof typeof PATHS

export function Icon(props: { name: IconName }) {
  return (
    <svg
      class={['icon', { solid: props.name === 'play', dots: props.name === 'more' }]}
      viewBox="0 0 20 20"
      width="18"
      height="18"
      aria-hidden="true"
    >
      <path d={PATHS[props.name]} />
    </svg>
  )
}
