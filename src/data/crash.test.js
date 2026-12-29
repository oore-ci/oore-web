import { describe, expect, test } from 'bun:test'
import {
  crashDrawing,
  crashesOf,
  crashState,
  eventFacts,
  momentLines,
  partsOf,
  reachText,
  stackLines,
  stacksOf,
  stackTitle,
} from './crash'

const crash = { id: 'a1', kind: 'crash', title: 'cart.dart line 8' }
const report = { issue: crash, signals: [], state: 'open' }

describe('a crash from Crashlytics', () => {
  test('its badge says what somebody decided about it, then what it is', () => {
    expect(crashState(report).text).toBe('Crash')
    expect(crashState({ ...report, state: 'closed' }).text).toBe('Closed')
    expect(crashState({ ...report, state: 'muted' }).is).toBe('none')
    expect(crashState({ ...report, signals: ['regressed'] }).text).toBe(
      'Came back',
    )
    expect(crashState({ ...report, issue: { ...crash, kind: 'anr' } })).toEqual(
      { is: 'bad', text: 'ANR' },
    )
    expect(
      crashState({ ...report, issue: { ...crash, kind: 'non_fatal' } }),
    ).toEqual({ is: 'none', text: 'Non-fatal' })
  })

  test('a count nobody knows is not a zero', () => {
    expect(reachText({})).toBe('Unknown')
    expect(reachText({ events: 1200, devices: 1 })).toBe('1,200 on 1 device')
    expect(crashDrawing([])).toBe(undefined)
  })

  test('each device has its part of all reports, the most first', () => {
    expect(
      partsOf([
        { name: 'Pixel 8', events: 1, devices: 1 },
        { name: '', events: 3, devices: 2 },
      ]).map(({ name, share }) => [name, share]),
    ).toEqual([
      ['Unknown', 0.75],
      ['Pixel 8', 0.25],
    ])
    expect(partsOf([{ name: 'Pixel 8' }])[0].share).toBe(0)
  })

  test('the blamed call stands out and the ones around the app are dim', () => {
    const own = { symbol: 'apply', file: 'cart.dart', line: 8, own: true }
    const lines = stackLines({
      frames: [
        { symbol: 'firstWhere', library: 'libapp.so' },
        { ...own, blamed: true },
        own,
      ],
    })
    expect(lines.map(({ kind }) => kind)).toEqual(['dim', 'err', undefined])
    expect(lines[0].text).toBe('firstWhere (libapp.so)')
    expect(lines[1].text).toBe('apply (cart.dart:8)')
    // Without the app's own code nothing is told apart.
    expect(stackLines({ frames: [{ symbol: 'x' }] })[0]).toEqual({
      n: 1,
      text: 'x',
      kind: undefined,
    })
  })

  test('what broke is shown and the other threads wait', () => {
    const cause = { kind: 'exception', title: 'E', caused_previous: true }
    const idle = { kind: 'thread', title: 'pool-1' }
    expect(stacksOf({ traces: [cause, idle] })).toEqual({
      lead: [cause],
      rest: [idle],
    })
    expect(stacksOf({ traces: [idle] }).lead).toEqual([idle])
    expect(stackTitle(cause)).toBe('Caused by E')
    expect(stackTitle(idle)).toBe('Thread pool-1')
  })

  test('what a device did not say is left out', () => {
    const facts = eventFacts({
      event: { version: '2.4.0 (141)', device: 'Pixel 8', system: '' },
      modified_system: false,
      process_state: 'background',
    })
    expect(facts.map(({ label, value }) => `${label}: ${value}`)).toEqual([
      'Version: 2.4.0 (141)',
      'Device: Pixel 8',
      'App was in: Background',
    ])
  })

  test('log lines and events are one story in the order it happened', () => {
    const lines = momentLines({
      logs: [{ at: 20, text: 'saved' }],
      breadcrumbs: [{ at: 10, text: 'screen_view' }],
    })
    expect(lines.map(({ text }) => text)).toEqual(['screen_view', 'saved'])
  })

  test('a version leads with what is new in it', () => {
    const old = { ...crash, id: 'old', devices: 90, events: 99 }
    const fresh = { ...crash, id: 'new', devices: 2, events: 3 }
    const brought = { new_issues: [{ ...fresh, regressed: false }] }
    const all = crashesOf(brought, [old, fresh])
    expect(all.map(({ badge, id }) => [id, badge.text])).toEqual([
      ['new', 'New crash'],
      ['old', 'Crash'],
    ])
    // An older daemon lists none, and knows the new ones.
    expect(crashesOf(brought, undefined).map(({ id }) => id)).toEqual(['new'])
    expect(crashesOf(brought, [])).toEqual([])
  })
})
