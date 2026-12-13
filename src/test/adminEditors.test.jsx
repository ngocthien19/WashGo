import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { fixtureTransport } from '~/test/fixtureTransport'
import { setupAdminLockers } from '../../tests/e2e/helpers/adminLockerSession'
import { setupAdminMerchants } from '../../tests/e2e/helpers/adminMerchantSession'
import LockerEditor from '~/pages/admin/Lockers/components/LockerEditor'
import MerchantEditor from '~/pages/admin/Merchants/components/MerchantEditor'
import LockersPage from '~/pages/admin/Lockers/LockersPage'
import MerchantsPage from '~/pages/admin/Merchants/MerchantsPage'
let transport
beforeEach(async () => {
  await i18n.changeLanguage('en')
  vi.stubGlobal('IntersectionObserver', class {
    observe() {} unobserve() {} disconnect() {}
  })
  transport = fixtureTransport()
})
afterEach(() => transport.restore())
const cases = [
  ['locker', setupAdminLockers, LockerEditor, LockersPage, 'lockers', 'admin.lockers.fields.name', 'Central Locker'],
  ['merchant', setupAdminMerchants, MerchantEditor, MerchantsPage, 'merchants', 'admin.merchants.fields.businessName', 'Ben Thanh Laundry']
]
describe.each(cases)('%s administration', (kind, setup, Editor, Page, collection, label, name) => {
  it('loads real adapter data, opens a record, and keeps navigation read-only', async () => {
    await setup(transport.page)
    render(<MemoryRouter>
      <Page />
    </MemoryRouter>)
    const record = await screen.findByText(name)
    expect(screen.getByRole('table')).toBeInTheDocument()
    fireEvent.click(record)
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent(name))
    expect(transport.calls.some(call => ['PUT', 'DELETE'].includes(call.method))).toBe(false)
  })
  it.each(['unchanged', 'changed', 'stale', 'unknown', 'rejected'])('handles a %s edit with revision protection', async outcome => {
    const state = await setup(transport.page)
    const row = structuredClone(state[collection][0])
    // The fixture upgrade sets the version when its first request runs.
    row.version = 'version-1'
    const onSaved = vi.fn(), onClose = vi.fn()
    if (outcome === 'stale') {
      if (kind === 'locker') {
        state.stale = true; state.reads = 1
      } else {
        state.changeBeforeSave = true; state.reads[row.id] = 1
      }
    }
    if (outcome === 'unknown') {
      if (kind === 'locker') {
        state.unknown = true
      } else {
        state.updateUnknown = true
      }
    }
    if (outcome === 'rejected' && kind === 'locker') {
      state.reject = true
    }
    render(<MemoryRouter>
      <Editor
        {...{ [kind]: row }}
        onSaved={onSaved}
        onClose={onClose}
      />
    </MemoryRouter>)
    const field = screen.getByRole('textbox', { name: i18n.t(label) })
    if (outcome !== 'unchanged') {
      fireEvent.change(field, { target: { value: 'Updated location name' } })
    }
    fireEvent.submit(field.closest('form'))
    if (outcome === 'changed' || outcome === 'unchanged' && kind === 'locker' || outcome === 'rejected' && kind === 'merchant') {
      await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
      expect(state.writes.length).toBe(1)
    } else {
      await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
      expect(onSaved).not.toHaveBeenCalled()
      if (['unchanged', 'stale'].includes(outcome)) {
        expect(state.writes).toHaveLength(0)
      }
      if (outcome === 'unknown') {
        fireEvent.submit(field.closest('form'))
        expect(state.writes).toHaveLength(1)
      }
    }
  })
})
