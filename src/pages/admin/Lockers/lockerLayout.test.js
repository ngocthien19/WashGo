import { expect, it } from 'vitest'
import { groupKey, validLayoutPlan, savedLayoutMatches } from './lockerLayout'
import { lockerDefaults, lockerPayload, lockerFieldErrors, lockerSchema } from './lockerModel'

const locker = { id: 'locker', version: 'v1', boxLayoutVersion: 'layout1', boxes: [{ id: 'old', boxNumber: '9', size: 2 }], status: 1 }
const plan = { boxLayoutVersion: 'layout1', totalBoxes: 2, keptCount: 1,
  boxLayout: [{ id: 'old', boxNumber: '9', size: 2 }, { id: null, boxNumber: '15', size: 1 }],
  added: [{ boxNumber: '15', size: 1 }], removed: [] }
const groups = [{ size: 2, count: 1 }, { size: 1, count: 1 }]

it('checks plan counts and identifiers without renumbering existing compartments', () => {
  expect(validLayoutPlan(plan, groups)).toBe(true)
  expect(validLayoutPlan({ ...plan, keptCount: 2 }, groups)).toBe(false)
  expect(validLayoutPlan({ ...plan, boxLayout: [plan.boxLayout[0], plan.boxLayout[0]] }, groups)).toBe(false)
  expect(validLayoutPlan({ ...plan, boxLayoutVersion: '' }, groups)).toBe(false)
  expect(validLayoutPlan(plan, [{ size: 2, count: 2 }])).toBe(false)
  expect(groupKey(groups)).toBe(groupKey([...groups].reverse().concat({ size: 3, count: 0 })))
})

it('reads existing sizes and sends the exact BE plan only when one was provided', () => {
  const defaults = lockerDefaults(locker)
  expect(defaults.boxGroups).toEqual([{ size: 2, count: 1 }])
  const body = lockerPayload(defaults, locker, null, [], plan)
  expect(body.boxLayout).toEqual(plan.boxLayout)
  expect(body.expectedBoxLayoutVersion).toBe('layout1')
  expect(lockerPayload(defaults, locker, null, [])).not.toHaveProperty('boxLayout')
  expect(lockerFieldErrors({ response: { data: { errors: { 'groups[1].count': ['Server error'], boxLayout: ['Blocked box'] } } } })).toEqual([['boxGroups[1].count', 'Server error'], ['boxGroups', 'Blocked box']])
})

it('does not report success if an older BE ignores the submitted layout', () => {
  expect(savedLayoutMatches({ boxLayoutVersion: 'layout1', boxes: locker.boxes }, plan.boxLayout)).toBe(false)
  const saved = { boxLayoutVersion: 'layout2', boxes: [plan.boxLayout[0], { ...plan.boxLayout[1], id: 'new' }] }
  expect(savedLayoutMatches(saved, plan.boxLayout)).toBe(true)
  expect(savedLayoutMatches({ ...saved, boxes: saved.boxes.map(box => ({ ...box, size: 3 })) }, plan.boxLayout)).toBe(false)
})

it('permits zero-count edit groups but requires at least one compartment overall', async () => {
  const values = { ...lockerDefaults(), name: 'Station', address: 'Street', city: 'City', latitude: 10, longitude: 106, boxGroups: [{ size: 2, count: 0 }, { size: 1, count: 1 }] }
  expect(await lockerSchema.isValid(values, { context: { editing: true } })).toBe(true)
  expect(await lockerSchema.isValid(values)).toBe(false)
  expect(await lockerSchema.isValid({ ...values, boxGroups: [{ size: 2, count: 0 }] }, { context: { editing: true } })).toBe(false)
})
