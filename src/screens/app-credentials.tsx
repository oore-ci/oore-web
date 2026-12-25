// Everything stored for an app, and what it gets from the organization: the
// files it signs with, its store accounts and its secrets.
import type { Project } from '@oore/client/models'
import { useCredentials } from '../data/credential-actions'
import { Accounts } from './accounts'
import { Secrets } from './secrets'
import { SigningFiles } from './signing-files'

export function AppCredentials(props: { project: Project }) {
  const known = useCredentials(() => props.project.id)
  const scope = () => ({ projectId: props.project.id })
  return (
    <>
      <SigningFiles project={props.project} />
      <Accounts scope={scope()} known={known} />
      <Secrets scope={scope()} known={known} />
    </>
  )
}
