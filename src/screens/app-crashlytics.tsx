// Where an app's numbers by version come from, beside the numbers.
import { Section } from '../kit'
import { Firebase } from './app-firebase'

export function Crashlytics(props: { projectId: string }) {
  return (
    <Section title="Crash reports">
      <Firebase projectId={props.projectId} />
    </Section>
  )
}
