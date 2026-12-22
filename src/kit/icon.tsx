// Small drawings for the frame and for a few buttons. Each stands beside its
// word, or on a button whose label says it.
const PATHS = {
  search: 'M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Zm4.2-1.3 3.8 3.8',
  filter: 'M4 6h12M6.5 10h7M9 14h2',
  down: 'm6 8 4 4 4-4',
  up: 'm6 12 4-4 4 4',
  left: 'm12 5.5-4.5 4.5 4.5 4.5',
  right: 'm8 5.5 4.5 4.5-4.5 4.5',
  close: 'm6 6 8 8m0-8-8 8',
  inbox: 'M3.5 5h13M3.5 10h13M3.5 15h8',
  builds:
    'm10 2.7-6.5 3.7v7.2l6.5 3.7 6.5-3.7V6.4zM3.5 6.4l6.5 3.7 6.5-3.7M10 10.1v7.2',
  releases:
    'M4.2 12.5c-1.2 1-1.6 4.1-1.6 4.1s3.1-.4 4.1-1.6M7.5 12.5 5 10c.8-3.3 3.3-7.5 11.7-7.5 0 8.4-4.2 10.9-7.5 11.7zM12 8h.01',
  approvals:
    'M10 2.7 4.2 5.2v4.2c0 4.1 2.5 6.6 5.8 8.2 3.3-1.6 5.8-4.1 5.8-8.2V5.2zM7.5 10l1.7 1.7L12.6 8.3',
  insights: 'M3.5 16.5v-13M3.5 16.5h13M7 13.2V10m3.4 3.2V6.7m3.3 6.5v-5',
  apps: 'M3.5 3.5h5v5h-5zM11.5 3.5h5v5h-5zM3.5 11.5h5v5h-5zM11.5 11.5h5v5h-5z',
  machine:
    'M4.5 3.5h11a1 1 0 0 1 1 1V8a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1zM4.5 11h11a1 1 0 0 1 1 1v3.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V12a1 1 0 0 1 1-1zM6.7 6.2h.01M6.7 13.7h.01',
  settings:
    'M3.5 6.5h6m4 0h3M3.5 13.5h2.5m4 0h6.5M11.5 8.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 15.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  pin: 'M7.5 3.5h5l-.7 5 2.7 2.7H5.5l2.7-2.7zM10 11.2v5.3',
  more: 'M4.5 10h.01M10 10h.01M15.5 10h.01',
  play: 'M7 5v10l8-5z',
} as const

export type IconName = keyof typeof PATHS

export function Icon(props: { name: IconName }) {
  return (
    <svg
      class={[
        'icon',
        { solid: props.name === 'play', dots: props.name === 'more' },
      ]}
      viewBox="0 0 20 20"
      width="16"
      height="16"
      aria-hidden="true"
    >
      <path d={PATHS[props.name]} />
    </svg>
  )
}
