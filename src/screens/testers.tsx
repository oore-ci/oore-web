// Who builds are sent to, and what they wrote back.
import { Page } from '../kit'
import { LatestNotes } from './latest-notes'
import { TesterGroups } from './tester-groups'

export default function Testers() {
  return (
    <Page title="Testers">
      <TesterGroups />
      <LatestNotes />
    </Page>
  )
}
