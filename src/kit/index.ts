// The closed kit. Screens import from here and nowhere else, and never write
// a class, a style or an HTML element other than a link. Adding an export
// means changing `kit.test.js`, which is the review gate for a new part.
//
// Notice belongs to the shell, so it is not exported here.
export {
  Board,
  Queue,
  Ticket,
  Verdict,
  type Waiting,
} from './board'
export { ActButton, Button, type Act } from './button'
export { Cover, type App } from './cover'
export { coverLook as coverOf } from './cover-look'
export { Dial, type StateName } from './dial'
export { Face, Faces } from './face'
export { Field, type FieldProps, type Option } from './field'
export { Line, type Lane, type Stop } from './line'
export { Log, type LogLine } from './log'
export { Menu, type MenuItem } from './menu'
export { Meter } from './meter'
export { useOverlays, type Ask } from './overlays'
export { Page, type Crumb, type Fact, type Picked } from './page'
export { Pending } from './pending'
export { Empty, Fold, Group, Opened, Row, Runs, Section } from './section'
export { Sheet } from './sheet'
export { Split } from './split'
export { Steps, type Step } from './steps'
export { Strip, type Mark } from './strip'
export { Table, type Column } from './table'
export { Tabs, type Tab } from './tabs'
export { took } from './took'
export { Ticks, Track, type Ran } from './track'
export {
  Bad,
  Cause,
  Chip,
  Copy,
  Mono,
  Qr,
  Sentence,
  Turn,
  type Said,
} from './values'
