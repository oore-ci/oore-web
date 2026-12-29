import { describe, expect, test } from 'bun:test'
import {
  kindName,
  usersOf,
  appleChoices,
  appsUsing,
  blockedDeletion,
  availableTo,
  changeWarning,
  credentialLine,
  deletionOf,
  disconnection,
  EVERYONE,
  googleChoices,
  holding,
  lastUse,
  likely,
  removalOf,
  rowTitle,
  scopeOf,
  sharedInstead,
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
const coin = { ...play, project_id: 'c', project_name: 'Coin' }
const firebase = { ...play, purpose: 'firebase' }

describe('credentials', () => {
  test('where one is stored', () => {
    expect(scopeOf(org)).toBe('instance')
    expect(scopeOf(own)).toEqual({ projectId: 'p' })
    expect(scopeOf(inPipeline)).toEqual({ pipelineId: 'l' })
  })

  test('a Google account is named by what it is for', () => {
    expect(rowTitle(own)).toBe('Google account')
    expect(rowTitle({ ...own, used_by: [firebase] })).toBe('Firebase')
    expect(rowTitle({ ...own, used_by: [play, firebase] })).toBe('Google Play')
    expect(rowTitle({ ...own, kind: 'secret' })).toBe('PLAY')
  })

  test('in an app a line says what uses it', () => {
    expect(usesLine([])).toBe('')
    expect(usesLine([play, firebase])).toBe('Used by Google Play and Firebase')
    expect(usesLine([{ ...play, pipeline_name: 'Nightly' }])).toBe(
      'Used by Nightly',
    )
    const used = google({ detail: 'a@b', used_by: [play] })
    expect(credentialLine(used, true)).toBe('a@b · Used by Google Play')
    // The logos of its apps say it there.
    expect(credentialLine(used, false)).toBe('a@b')
  })

  test('an app that uses it twice is named once', () => {
    expect(appsUsing([play, coin, firebase])).toEqual([
      { app: { id: 'p', name: 'Shop' }, what: ['Google Play', 'Firebase'] },
      { app: { id: 'c', name: 'Coin' }, what: ['Google Play'] },
    ])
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

  test('one in use has to be removed before it can be deleted', () => {
    const used = { ...own, used_by: [play, firebase] }
    expect(holding(used, [used])).toEqual([play, firebase])
    // A connection has picked this very one: another of its name is no help.
    expect(holding(used, [used, org])).toEqual([play, firebase])
    // A pipeline asks by name, and finds the shared one from then on.
    const asked = { ...own, used_by: [{ ...play, pipeline_id: 'l' }] }
    expect(holding(asked, [asked, org])).toEqual([])
    // Nothing but its own app uses it, so one step does both.
    expect(blockedDeletion(used, appsUsing([play, firebase]))).toEqual({
      title: 'publisher@acme is in use',
      consequence:
        'This stops working until you pick another: Google Play and Firebase of Shop.',
      verb: 'Remove and delete',
    })
    const all = { ...org, used_by: [play] }
    expect(blockedDeletion(all, appsUsing([play])).verb).toBe(
      'Remove from Shop',
    )
    expect(blockedDeletion(org, appsUsing([play, coin]))).toMatchObject({
      consequence: expect.stringContaining('from Shop and Coin first'),
      verb: 'Remove from all',
    })
  })

  test('removing it says which apps lose it, and that the key stays', () => {
    expect(removalOf(org, appsUsing([play]))).toEqual({
      title: 'Remove publisher@acme from Shop?',
      consequence:
        'This stops working until you pick another: Google Play of Shop. The key itself stays in Oore.',
      verb: 'Remove',
    })
    expect(removalOf(org, appsUsing([play, coin])).title).toBe(
      'Remove publisher@acme from 2 apps?',
    )
  })

  test('deleting names the workflow files that still ask for it', () => {
    const file = { project_id: 'p', project_name: 'Shop', path: '.oore.yaml' }
    expect(deletionOf(own, [own]).consequence).toContain('Nothing uses it')
    expect(deletionOf(own, [own, org]).consequence).toContain('takes over')
    expect(
      deletionOf({ ...own, named_in: [file] }, [own]).consequence,
    ).toContain('.oore.yaml of Shop')
  })

  test('a change warns only about files that stop finding it', () => {
    const named = {
      ...org,
      named_in: [
        { project_id: 'p', project_name: 'Shop', path: '.oore.yaml' },
        { project_id: 'c', project_name: 'Coin', path: 'ci.yaml' },
      ],
    }
    expect(changeWarning(named, 'PLAY', EVERYONE)).toBe(undefined)
    const moved = changeWarning(named, 'PLAY', 'p')
    expect(moved.consequence).toContain('ci.yaml of Coin')
    expect(moved.consequence).not.toContain('Shop')
    expect(changeWarning(named, 'NEW', EVERYONE).consequence).toContain(
      '.oore.yaml of Shop and ci.yaml of Coin',
    )
    expect(changeWarning(org, 'NEW', EVERYONE)).toBe(undefined)
  })

  test('a table says what a key is, who may use it and who does', () => {
    expect(availableTo(org)).toBe('All apps')
    const own = google({
      project_id: 'p',
      project_name: 'Shop',
      scope: 'project',
      used_by: [{ project_id: 'p', project_name: 'Shop', purpose: 'firebase' }],
      named_in: [
        { project_id: 'p', project_name: 'Shop', path: '.oore.yaml' },
        { project_id: 'c', project_name: 'Coin', path: 'ci.yaml' },
      ],
    })
    expect(availableTo(own)).toBe('Shop')
    expect(availableTo({ ...own, pipeline_name: 'Release' })).toBe(
      'Release of Shop',
    )
    expect(kindName(own)).toBe('Firebase')
    expect(usersOf(own).map((app) => app.name)).toEqual(['Shop', 'Coin'])
  })

  test('an app picks from its own and the shared accounts', () => {
    const shared = google({ id: 's', name: 'TEAM' })
    const secret = google({ id: 'x', kind: 'secret', name: 'TOKEN' })
    expect(googleChoices([org, own, inPipeline, shared, secret])).toEqual([
      { id: 'own', title: 'publisher@acme', usual: false },
      { id: 'org', title: 'publisher@acme · PLAY · Shared', usual: false },
      { id: 's', title: 'publisher@acme · TEAM · Shared', usual: false },
      { id: 'new', title: 'A new .json file' },
    ])
    // The one that is connected stays in the list when it holds no Google key.
    expect(googleChoices([], { id: 'o', name: 'OLD' })[0]).toEqual({
      id: 'o',
      title: 'OLD',
    })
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
    ).toEqual({ id: 'k', title: 'Team · K1 · Shared' })
  })

  test('the shared account that could replace the own one', () => {
    const team = google({ id: 's', name: 'TEAM' })
    expect(sharedInstead([own, org, team], 'own')).toBe(org)
    expect(sharedInstead([own, team], 'own')).toBe(team)
    // Two others, and nothing says which.
    const more = google({ id: 't', name: 'OTHER' })
    expect(sharedInstead([own, team, more], 'own')).toBe(undefined)
    expect(sharedInstead([own, org], 'org')).toBe(undefined)
  })

  test('disconnecting names who stops, and the key that goes too', () => {
    const used = { ...own, used_by: [play] }
    expect(
      disconnection('Google Play', ['Beta', 'Release'], used, 'google_play')
        .consequence,
    ).toBe(
      'Beta and Release stop publishing to Google Play. Its key publisher@acme is deleted too.',
    )
    expect(
      disconnection('Google Play', [], org, 'google_play').consequence,
    ).toBe("This app's builds stop publishing to Google Play.")
    // Firebase still signs in with it.
    const twice = { ...own, used_by: [play, firebase] }
    expect(lastUse(twice, 'google_play')).toBe(false)
    expect(lastUse({ ...used, named_in: [{}] }, 'google_play')).toBe(false)
  })

  test("Google Play's usual name is what a sheet starts from", () => {
    const choice = (id, usual) => ({ id, title: id, usual })
    expect(
      likely([choice('CRASHES'), choice('PLAY_SERVICE_ACCOUNT_2', true)]),
    ).toBe('PLAY_SERVICE_ACCOUNT_2')
    expect(likely([choice('CRASHES'), choice('new')])).toBe('CRASHES')
  })
})
