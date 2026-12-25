// What a workflow does, in a line.
import type { PipelineWorkflowSummary } from '@oore/client/models'
import { platformName } from './pipelines'

export interface SetupLine {
  text: string
  /** It stops builds or will soon, so the row is drawn as broken. */
  bad?: boolean
}

/** What a workflow builds and where it sends it. */
export function workflowLine(workflow: PipelineWorkflowSummary): SetupLine {
  const wrong = workflow.errors?.[0]
  if (wrong) return { text: wrong, bad: true }
  const builds = workflow.platforms.map(platformName)
  // The daemon writes "ios publishes to the TestFlight group Internal
  // (workflows.release…)"; the row keeps where it goes.
  const sends = workflow.publishes.map((line) =>
    line.replace(/\s*\([^)]*\)$/, '').replace(/^\w+ publishes to (the )?/, ''),
  )
  return {
    text: [builds.join(', '), sends.join(', ')].filter(Boolean).join(' · '),
  }
}
