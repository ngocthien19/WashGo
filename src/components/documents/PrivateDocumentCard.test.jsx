import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import i18n from '~/i18n'
import { privateDocumentApi as api } from '~/apis/files/privateDocumentApi'
import PrivateDocumentCard from './PrivateDocumentCard'
vi.mock('~/apis/files/privateDocumentApi', async original => ({ ...await original(), privateDocumentApi: { content: vi.fn() } }))
const document = { fileId: 'file', originalFileName: 'license.pdf', contentType: 'application/pdf', size: 1024 }
beforeEach(async () => {
  vi.resetAllMocks(); await i18n.changeLanguage('en'); api.content.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' })); URL.createObjectURL = vi.fn(() => 'blob:document'); URL.revokeObjectURL = vi.fn(); vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})
const mount = value => render(<PrivateDocumentCard
  document={value || document}
  label="Business license"
/>)
const preview = () => fireEvent.click(screen.getByRole('button', { name: i18n.t('merchant.backendSync.preview') }))
it('does not fetch the document until the user previews it, then revokes the preview URL on close', async () => {
  mount(); expect(api.content).not.toHaveBeenCalled(); preview(); const frame = await screen.findByTitle(document.originalFileName); expect(frame).toHaveAttribute('src', 'blob:document'); fireEvent.click(screen.getAllByRole('button', { name: i18n.t('common.close') }).at(-1)); await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:document'))
})
it('downloads using the original filename and does not offer PDF preview for other types', async () => {
  mount({ ...document, contentType: 'image/jpeg' }); expect(screen.queryByRole('button', { name: i18n.t('merchant.backendSync.preview') })).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: i18n.t('merchant.backendSync.download') })); await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledOnce()); expect(api.content).toHaveBeenCalledWith(expect.objectContaining({ fileId: document.fileId }), expect.any(AbortSignal))
})
it('shows a fetch failure and allows an explicit retry', async () => {
  api.content.mockRejectedValueOnce(new Error('common.somethingWentWrongPleaseTryAgain')); mount(); preview(); expect(await screen.findByRole('alert')).toBeInTheDocument(); preview(); expect(await screen.findByTitle(document.originalFileName)).toBeInTheDocument(); expect(api.content).toHaveBeenCalledTimes(2)
})
it('cancels a pending document read when leaving and does not create a stale object URL', async () => {
  let complete; api.content.mockImplementation(() => new Promise(resolve => {
    complete = resolve
  })); const view = mount(); preview(); const signal = api.content.mock.calls[0][1]; expect(screen.getByRole('button', { name: i18n.t('merchant.backendSync.preview') })).toBeDisabled(); view.unmount(); await act(async () => complete(new Blob(['pdf']))); expect(signal.aborted).toBe(true); expect(URL.createObjectURL).not.toHaveBeenCalled()
})
