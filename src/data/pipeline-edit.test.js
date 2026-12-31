import { expect, test } from 'bun:test'
import { changes, editOf } from './pipeline-edit'

const was = editOf({
  name: 'Android',
  config_path: '.oore/android.yaml',
  workflow: 'release',
  timeout_minutes: 60,
})

test('a new name leaves the file and the limits as somebody else set them', () => {
  expect(changes(was, was)).toEqual({})
  expect(changes(was, { ...was, name: 'Play ' })).toEqual({ name: 'Play' })
})

test('an emptied workflow is cleared', () => {
  expect(changes(was, { ...was, workflow: '' })).toEqual({ workflow: null })
})
