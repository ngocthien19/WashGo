import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import i18n from '~/i18n'
import { fixtureTransport } from '~/test/fixtureTransport'
import { setupAdminFinance } from '../../tests/e2e/helpers/adminFinanceSession'
import FinanceRecordDialog from '~/pages/admin/Finance/components/FinanceRecordDialog'
import SettlementEditor from '~/pages/admin/Finance/components/SettlementEditor'
let transport
beforeEach(async () => {
  await i18n.changeLanguage('en'); transport = fixtureTransport()
})
afterEach(() => transport.restore())
const mount = (Component, props) => {
  const onSaved = vi.fn(); render(<MemoryRouter>
    <Component
      {...props}
      onSaved={onSaved}
      onClose={vi.fn()}
    />
  </MemoryRouter>); return onSaved
}
const submit = () => fireEvent.submit(document.querySelector('form'))
it.each(['pay', 'approve', 'reject', 'confirmRefund'])('requires confirmation before the %s finance mutation and sends the current version', async kind => {
  const state = await setupAdminFinance(transport.page); if (kind === 'confirmRefund') {
    state.refund.status = 2
  }
  const value = kind === 'pay' ? state.settlement : state.refund
  const onSaved = mount(FinanceRecordDialog, { kind, value })
  const check = await screen.findByRole('checkbox'); expect(state.writes).toHaveLength(0)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Reference checked  ' } }); fireEvent.click(check); submit()
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce()); expect(state.writes).toHaveLength(1); expect(state.writes[0].body).toMatchObject({ expectedVersion: 'version-1' })
})
it.each(['stale', 'unknown'])('blocks a %s settlement payment against duplicate writes', async outcome => {
  const state = await setupAdminFinance(transport.page)
  const onSaved = mount(FinanceRecordDialog, { kind: 'pay', value: state.settlement })
  const check = await screen.findByRole('checkbox'); if (outcome === 'stale') {
    state.settlement.version = 'version-2'
  } else {
    state.unknown = true
  }
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'PAY-REFERENCE' } }); fireEvent.click(check); submit()
  expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(onSaved).not.toHaveBeenCalled()
  const count = state.writes.length; submit(); expect(state.writes).toHaveLength(count)
})
it.each([false, true])('previews a settlement before creation and rechecks quote changes=%s', async changed => {
  const state = await setupAdminFinance(transport.page); const merchantId = state.commission.merchantId
  const onSaved = mount(SettlementEditor, { merchants: [{ id: merchantId, name: 'Central Laundry' }], defaultMerchant: merchantId })
  submit(); const confirm = await screen.findByRole('checkbox'); expect(state.writes).toHaveLength(0)
  state.changedPreview = changed; fireEvent.click(confirm); submit()
  if (changed) {
    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('admin.finance.changed')); expect(onSaved).not.toHaveBeenCalled(); expect(state.writes).toHaveLength(0)
  } else {
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce()); expect(state.writes).toHaveLength(1)
  }
})
