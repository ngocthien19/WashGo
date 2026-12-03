export const vi = { lockerGroups: {
  stat: { kept: 'Giữ {{count}} ô', added: 'Thêm {{count}} ô', removed: 'Gỡ {{count}} ô', total: 'Tổng sau lưu: {{count}} ô' },
  editHint: 'Nhập số lượng mong muốn theo kích thước rồi xem phương án trước khi lưu. Ô cũ giữ nguyên số và lịch sử; hệ thống chọn ô có thể gỡ và cấp số cho ô mới.',
  preview: 'Xem phương án thay đổi', previewRequired: 'Vui lòng xem phương án thay đổi ô tủ trước khi lưu. Nếu đổi số lượng hoặc kích thước, cần xem lại phương án.',
  unavailable: 'Chưa thể chỉnh sửa cấu hình ô tủ này. Vui lòng tải lại dữ liệu hoặc kiểm tra quyền thao tác.',
  summary: 'Giữ {{kept}} ô · Thêm {{added}} ô · Gỡ {{removed}} ô · Tổng sau lưu: {{total}} ô',
  added: 'Ô sẽ thêm', removed: 'Ô sẽ gỡ (giữ lịch sử)', box: 'Ô {{number}}', lockedBox: 'Ô {{number}} không thể gỡ hoặc đổi kích thước:',
  countRange: 'Số lượng phải từ 0 đến 200.', totalRange: 'Tổng số ô phải từ 1 đến 200.',
  hint: 'Thêm nhóm số lượng và kích thước. Ô tủ được đánh số liên tục theo thứ tự nhóm; tổng từ 1 đến 200 ô.',
  count: 'Số lượng', countFor: 'Số lượng nhóm {{index}}', sizeFor: 'Kích thước nhóm {{index}}',
  add: 'Thêm nhóm kích thước', remove: 'Xóa nhóm {{index}}', total: 'Tổng số ô: {{count}} / 200',
  unique: 'Mỗi kích thước chỉ chọn một nhóm.'
} }
export const en = { lockerGroups: {
  stat: { kept: 'Keep {{count}}', added: 'Add {{count}}', removed: 'Remove {{count}}', total: 'Total after saving: {{count}}' },
  editHint: 'Enter the desired quantities by size, then preview before saving. Existing compartments keep their numbers and history; the server selects removable compartments and assigns new numbers.',
  preview: 'Preview compartment changes', previewRequired: 'Preview compartment changes before saving. Changing quantities or sizes requires a new preview.',
  unavailable: 'This compartment layout cannot be edited yet. Reload the data or check your permissions.',
  summary: 'Keep {{kept}} · Add {{added}} · Remove {{removed}} · Total after saving: {{total}}',
  added: 'Compartments to add', removed: 'Compartments to remove (history retained)', box: 'Compartment {{number}}', lockedBox: 'Compartment {{number}} cannot be removed or resized:',
  countRange: 'Quantity must be from 0 to 200.', totalRange: 'The total number of compartments must be from 1 to 200.',
  hint: 'Add quantities by size. Compartments are numbered consecutively in group order, with 1 to 200 compartments in total.',
  count: 'Quantity', countFor: 'Quantity for group {{index}}', sizeFor: 'Size for group {{index}}',
  add: 'Add size group', remove: 'Remove group {{index}}', total: 'Total compartments: {{count}} / 200',
  unique: 'Use one group per compartment size.'
} }
