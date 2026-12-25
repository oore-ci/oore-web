import { describe, expect, test } from 'bun:test'
import { workflowLine } from './pipeline-setup'

describe('pipeline setup lines', () => {
  test('a workflow says what it builds and where it sends it', () => {
    expect(
      workflowLine({
        name: 'release',
        platforms: ['android', 'ios'],
        triggers: [],
        uses_pipeline_triggers: false,
        publishes: [
          'android publishes to the Google Play internal track (workflows.release.targets.android.publish.play)',
          'ios publishes to the TestFlight group Internal (workflows.release.targets.ios.publish.testflight)',
        ],
      }),
    ).toEqual({
      text: 'Android, iOS · Google Play internal track, TestFlight group Internal',
    })
    expect(
      workflowLine({
        name: 'broken',
        platforms: [],
        triggers: [],
        uses_pipeline_triggers: true,
        publishes: [],
        errors: ['steps must not be empty'],
      }),
    ).toEqual({ text: 'steps must not be empty', bad: true })
  })
})
