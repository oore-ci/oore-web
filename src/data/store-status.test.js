import { describe, expect, test } from 'bun:test'
import { fixOf, needsSomeone, problemOf, readLine } from './store-status'

const problem = (code, fix_url) => ({ code, message: 'No', fix_url })

describe('what a store last said', () => {
  test('in one line', () => {
    expect(readLine({ reading: true, checked_at: 1 }, 1000)).toBe('Reading now')
    expect(readLine({ reading: false, checked_at: 880 }, 1000)).toBe(
      'Read 2m ago',
    )
    expect(readLine({ reading: false }, 1000)).toBe('Not read yet')
  })

  test('a refusal is fixed at the store, or with another account', () => {
    const cloud = 'https://console.cloud.google.com/iam-admin/iam?project=42'
    expect(fixOf(problem('no_access', cloud))).toEqual({
      verb: 'Open Google Cloud',
      url: cloud,
    })
    const play = 'https://play.google.com/console/users-and-permissions'
    expect(fixOf(problem('no_access', play)).verb).toBe('Open Play Console')
    expect(fixOf(problem('key_invalid', cloud))).toEqual({ verb: 'Change' })
    // Only a web address is opened.
    expect(fixOf(problem('api_off', 'javascript:x'))).toEqual({
      verb: 'Change',
    })
    expect(needsSomeone(problem('unavailable'))).toBe(false)
  })

  test('an older daemon only has an error', () => {
    expect(problemOf({ error: 'Refused' })).toEqual({
      code: 'other',
      message: 'Refused',
    })
    expect(problemOf({ error: null })).toBe(undefined)
  })
})
