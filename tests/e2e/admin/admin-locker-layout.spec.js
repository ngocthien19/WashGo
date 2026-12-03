import { test, expect } from '@playwright/test'
import { setupAdminLockers, lockerId } from '../helpers/adminLockerSession'

async function setup(page) {
  const state = await setupAdminLockers(page)
  const locker = state.lockers[0]
  locker.canEditBoxLayout = true
  locker.boxLayoutVersion = 'layout-1'
  locker.boxes.forEach(box => {
    box.canEdit = [1, 4].includes(box.status)
    box.editBlockedReason = box.canEdit ? null : 'Compartment is in use.'
  })
  state.plans = []
  await page.route(`**/api/locker/${lockerId}/box-layout/plan`, async route => {
    const body = route.request().postDataJSON()
    state.plans.push(body)
    if (state.blockLayout) {
      return route.fulfill({ status: 409, json: { succeeded: false, message: 'Cannot remove compartment 2: occupied.', errors: { boxLayout: ['Compartment 2 is occupied.'] }, meta: { code: 'BoxLayoutBlocked' } } })
    }
    const count = body.groups.find(group => group.size === 1)?.count || 0
    const added = Array.from({ length: count }, (_, index) => ({ id: null, boxNumber: String(index + 5), size: 1, status: 1 }))
    const kept = locker.boxes.slice(0, 3).map(({ id, boxNumber, size }) => ({ id, boxNumber, size }))
    state.plan = { boxLayoutVersion: 'layout-1', totalBoxes: 3 + count, keptCount: 3, boxLayout: [...kept, ...added.map(({ boxNumber, size }) => ({ id: null, boxNumber, size }))], added, removed: [locker.boxes[3]] }
    return route.fulfill({ json: { succeeded: true, data: state.plan } })
  })
  await page.goto('/admin/lockers')
  await page.getByRole('button', { name: 'Actions for Central Locker', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Edit locker', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('tab', { name: 'Compartments', exact: true }).click()
  await expect(dialog.getByLabel('Quantity for group 1', { exact: true })).toHaveValue('4')
  await dialog.getByLabel('Quantity for group 1', { exact: true }).fill('3')
  await dialog.getByRole('button', { name: 'Add size group', exact: true }).click()
  return { state, dialog }
}

test('Admin reviews a server plan, invalidates it on edits and saves exact compartment IDs and versions', async ({ page }) => {
  const { state, dialog } = await setup(page)
  const save = dialog.getByRole('button', { name: 'Save locker', exact: true })
  const preview = dialog.getByRole('button', { name: 'Preview compartment changes', exact: true })
  await save.click()
  expect(state.writes).toHaveLength(0)
  await preview.click()
  const summary = dialog.getByRole('region', { name: 'Preview compartment changes', exact: true })
  await expect(summary).toContainText('Keep 3 · Add 1 · Remove 1 · Total after saving: 4')
  await expect(summary).toContainText('Compartment 4')
  await expect(summary).toContainText('Compartment 5')
  await dialog.getByLabel('Quantity for group 2', { exact: true }).fill('2')
  await expect(summary).toHaveCount(0)
  await save.click()
  expect(state.writes).toHaveLength(0)
  await preview.click()
  await expect(summary).toContainText('Total after saving: 5')
  await save.click()
  await expect(dialog).toHaveCount(0)
  expect(state.plans).toEqual([{ groups: [{ size: 2, count: 3 }, { size: 1, count: 1 }] }, { groups: [{ size: 2, count: 3 }, { size: 1, count: 2 }] }])
  expect(state.writes).toHaveLength(1)
  expect(state.writes[0].body).toMatchObject({ boxLayout: state.plan.boxLayout, expectedBoxLayoutVersion: 'layout-1', expectedVersion: 'version-1' })
  expect(state.writes[0].body.boxLayout.slice(0, 3).map(box => box.id)).toEqual(state.lockers[0].boxes.slice(0, 3).map(box => box.id))
  expect(state.writes[0].body).not.toHaveProperty('boxes')
})

test('blocked plans and stale layout writes keep the editor open without automatic resubmission', async ({ page }) => {
  const { state, dialog } = await setup(page)
  state.blockLayout = true
  const preview = dialog.getByRole('button', { name: 'Preview compartment changes', exact: true })
  await preview.click()
  await expect(dialog.getByText('Cannot remove compartment 2: occupied.', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Save locker', exact: true }).click()
  expect(state.writes).toHaveLength(0)
  state.blockLayout = false
  await preview.click()
  await expect(dialog.getByRole('region', { name: 'Preview compartment changes', exact: true })).toBeVisible()
  let writes = 0
  await page.route('**/api/locker', route => {
    if (route.request().method() !== 'PUT') {
      return route.fallback()
    }
    writes++
    return route.fulfill({ status: 409, json: { succeeded: false, message: 'Compartment layout changed. Reload the locker.', meta: { code: 'BoxLayoutChanged' } } })
  })
  await dialog.getByRole('button', { name: 'Save locker', exact: true }).click()
  await expect(dialog.getByText('Compartment layout changed. Reload the locker.', { exact: true })).toBeVisible()
  await expect(dialog.getByRole('region', { name: 'Preview compartment changes', exact: true })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Save locker', exact: true }).click()
  expect(writes).toBe(1)
})

test('an unknown layout write blocks repeat submission and keeps the reviewed plan', async ({ page }) => {
  const { state, dialog } = await setup(page)
  await dialog.getByRole('button', { name: 'Preview compartment changes', exact: true }).click()
  await expect(dialog.getByRole('region', { name: 'Preview compartment changes', exact: true })).toBeVisible()
  state.unknown = true
  await dialog.getByRole('button', { name: 'Save locker', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Save locker', exact: true })).toBeDisabled()
  await expect(dialog.getByRole('region', { name: 'Preview compartment changes', exact: true })).toBeVisible()
  expect(state.writes).toHaveLength(1)
})
