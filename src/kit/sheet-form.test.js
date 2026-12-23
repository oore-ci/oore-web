import { expect, test } from 'bun:test'
import { changes, same } from './sheet-form'

test('a sheet has something to lose until it is back to what it was', () => {
  const form = changes()
  const name = Symbol('name')
  const apps = Symbol('apps')
  expect(form.any()).toBe(false)
  form.typed(name, 'Beta', 'Beta c')
  form.typed(name, 'Beta c', 'Beta crew')
  expect(form.any()).toBe(true)
  form.typed(name, 'Beta crew', 'Beta')
  expect(form.any()).toBe(false)
  form.typed(apps, [], ['one'])
  expect(form.any()).toBe(true)
  form.forget()
  expect(form.any()).toBe(false)
})

test('the same choices in another order are the same', () => {
  expect(same(['a', 'b'], ['b', 'a'])).toBe(true)
  expect(same(['a'], ['a', 'b'])).toBe(false)
  expect(same('', '')).toBe(true)
})
