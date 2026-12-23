// Kit: When. How long ago something was, the way the reader asked for it. The
// exact time and its zone are on hover.
import { exactly, since } from '../data/time'

export function When(props: { at: number }) {
  return <time title={exactly(props.at)}>{since(props.at)}</time>
}
