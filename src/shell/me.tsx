// The signed-in person's face, which leads to their own page.
import type { User } from '@oore/client/models'
import { Face } from '../kit/face'

export default function Me(props: { user: User }) {
  const name = () => props.user.display_name?.trim() || props.user.email
  return <Face name={name()} size="l" />
}
