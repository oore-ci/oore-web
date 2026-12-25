import { describe, expect, test } from 'bun:test'
import {
  accountLine,
  appleChoices,
  deletionOf,
  googleChoices,
  likely,
  scopeOf,
  signingDeletion,
  standIn,
  usesLine,
} from './credentials'

const google = (more) => ({
  id: 'g',
  kind: 'google_service_account',
  scope: 'instance',
  name: 'PLAY',
  detail: 'publisher@acme.iam.gserviceaccount.com',
  used_by: [],
  ...more,
})
const own = google({ id: 'own', scope: 'project', project_id: 'p' })
const inPipeline = google({
  id: 'pipe',
  scope: 'pipeline',
  project_id: 'p',
  pipeline_id: 'l',
})
const org = google({ id: 'org', overridden: true })
const play = {
  purpose: 'google_play',
  project_id: 'p',
  project_name: 'Shop',
}
const firebase = { ...play, purpose: 'firebase' }

describe('credentials', () => {
  test('where one is stored', () => {
    expect(scopeOf(org)).toBe('instance')
    expect(scopeOf(own)).toEqual({ projectId: 'p' })
    expect(scopeOf(inPipeline)).toEqual({ pipelineId: 'l' })
  })

  test('uses are what they are for in an app, and apps over all of them', () => {
    expect(usesLine([], true)).toBe('')
    expect(usesLine([play, firebase], true)).toBe(
      'Used by Google Play and Firebase',
    )
    expect(usesLine([play, firebase], false)).toBe('Used by Shop')
    const many = ['A', 'B', 'C', 'D', 'E'].map((project_name) => ({
      ...play,
      project_name,
    }))
    expect(usesLine(many, false)).toBe('Used by A, B, C and 2 more')
    expect(usesLine([{ ...play, pipeline_name: 'Nightly' }], true)).toBe(
      'Used by Nightly',
    )
  })

  test("the organization's says when the app's own wins", () => {
    expect(accountLine(org, true)).toContain("The app's own is used")
  })

  test('the next wider secret of the name takes over', () => {
    const all = [own, inPipeline, org]
    expect(standIn(inPipeline, all)).toBe(own)
    expect(standIn(inPipeline, [inPipeline, org])).toBe(org)
    expect(standIn(own, all)).toBe(org)
    expect(standIn(org, all)).toBe(undefined)
    // A pipeline's own is no help to the app.
    expect(standIn(own, [own, inPipeline])).toBe(undefined)
    expect(standIn(own, [own, { ...org, name: 'OTHER' }])).toBe(undefined)
  })

  test('deleting says what stops, and only then insists', () => {
    const used = { ...own, used_by: [play, firebase] }
    expect(deletionOf(used, [used], true)).toEqual({
      consequence:
        'It is in use. Until you pick another, this stops working: Google Play and Firebase.',
      force: true,
    })
    expect(
      deletionOf({ ...org, used_by: [play] }, [org], false).consequence,
    ).toContain('Google Play of Shop')
    expect(deletionOf(used, [used, org], true).force).toBe(false)
    expect(deletionOf(own, [own], true)).toEqual({
      consequence: 'Builds that read it fail until it is added again.',
      force: false,
    })
  })

  test('signing files name the pipelines that would stop signing', () => {
    expect(signingDeletion({ used_by_pipelines: [] }).force).toBe(false)
    expect(
      signingDeletion({
        used_by_pipelines: [{ pipeline_id: '1', pipeline_name: 'Release' }],
      }),
    ).toEqual({
      consequence: 'Until you pick another, these cannot sign: Release.',
      force: true,
    })
  })

  test("an app picks from its own and the organization's accounts", () => {
    const shared = google({ id: 's', name: 'TEAM' })
    const secret = google({ id: 'x', kind: 'secret', name: 'TOKEN' })
    expect(
      googleChoices([own, inPipeline, org, shared, secret], 'PLAY'),
    ).toEqual([
      { id: 'PLAY', title: 'PLAY · publisher' },
      { id: 'TEAM', title: 'TEAM · publisher · Organization' },
      { id: 'new', title: 'A new .json file' },
    ])
    // The one that is connected stays in the list when it holds no Google key.
    expect(googleChoices([], 'OLD')[0]).toEqual({ id: 'OLD', title: 'OLD' })
    expect(
      appleChoices([
        {
          id: 'k',
          kind: 'app_store_connect_key',
          scope: 'instance',
          name: 'Team',
          detail: 'K1',
        },
      ])[0],
    ).toEqual({ id: 'k', title: 'Team · K1 · Organization' })
  })
  test("Google Play's usual name is what a sheet starts from", () => {
    const choice = (id) => ({ id, title: id })
    expect(likely([choice('CRASHES'), choice('PLAY_SERVICE_ACCOUNT_2')])).toBe(
      'PLAY_SERVICE_ACCOUNT_2',
    )
    expect(likely([choice('CRASHES'), choice('new')])).toBe('CRASHES')
  })
})
