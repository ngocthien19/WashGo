export const vi = {
  commissionLedger: {
    title: 'Hoa hồng theo đơn', recorded: 'Phân bổ trên khoản thu đã ghi nhận', storage: 'Phí lưu giữ tại Merchant', cancellation: 'Phân bổ phí hủy',
    restricted: 'Chỉ hiển thị phần tài chính được ghi nhận cho cửa hàng của bạn.',
    basis: 'Cơ sở theo bảng kê BE sau giảm giá và điểm. Thanh toán từng phần không làm giảm cơ sở đã chốt.',
    payoutHint: 'Phần Merchant được hưởng gồm các khoản thu hợp lệ và điều chỉnh; chưa phải xác nhận đã chuyển tiền cho cửa hàng.',
    lockedAt: 'Chốt lúc {{at}}', reportBasis: 'Khoản Merchant được hưởng do BE tổng hợp từ tiền dịch vụ, phần phí lưu giữ/phí hủy hợp lệ, tài trợ điểm và điều chỉnh. Không cộng lại các phần đã nằm trong tổng.',
    status: { Locked: 'Đã chốt', Provisional: 'Dự kiến — chưa chốt', Legacy: 'Dữ liệu cũ — cần rà soát cơ sở hoa hồng', Unavailable: 'Chưa có dữ liệu hoa hồng' },
    eligibility: { Eligible: 'Merchant đã nhận và xác nhận thực tế, đủ điều kiện chia phí hủy.', NotReceived: 'Merchant chưa nhận đồ; phí hủy thuộc WashGo.', NotConfirmed: 'Chưa xác nhận thực tế; Merchant chưa đủ điều kiện hưởng.', RequiresReview: 'Chưa đủ căn cứ xác định phân bổ; cần rà soát.' },
    fields: {
      base: 'Cơ sở tính hoa hồng', rate: 'Tỷ lệ WashGo', commission: 'Hoa hồng WashGo', afterCommission: 'Giá trị sau hoa hồng', payout: 'Phần Merchant được hưởng',
      grossQuoted: 'Phí lưu giữ theo bảng kê', merchantQuoted: 'Phần Merchant theo bảng kê', grossCollected: 'Phí lưu giữ đã thu', platformCommissionCollected: 'Hoa hồng WashGo đã ghi nhận', merchantCollected: 'Phần Merchant đã ghi nhận', merchantSettled: 'Phần Merchant thuộc kỳ đã chi trả',
      fee: 'Phí hủy phải thu', paid: 'Phí hủy đã thu/cấn trừ', outstanding: 'Phí hủy còn thiếu', platformQuoted: 'Phần WashGo theo bảng kê', platformCollected: 'Phần WashGo đã ghi nhận',
      storageFeeIncome: 'Thu nhập từ phí lưu giữ', cancellationFeeIncome: 'Thu nhập từ phí hủy', storageFeeCommission: 'Hoa hồng phí lưu giữ', storageFeePlatformRevenue: 'Phần WashGo hưởng từ phí lưu giữ'
    }
  }
}

export const en = {
  commissionLedger: {
    title: 'Order commission', recorded: 'Allocation of recorded collections', storage: 'Storage at the shop', cancellation: 'Cancellation fee allocation',
    restricted: 'Only financial entries recorded for your shop are available.',
    basis: 'The backend statement determines the basis after discounts and points. Partial payments do not reduce the locked basis.',
    payoutHint: 'The shop share includes confirmed collections and adjustments; it does not confirm a bank transfer to the shop.',
    lockedAt: 'Locked at {{at}}', reportBasis: 'The backend aggregates service revenue, eligible storage/cancellation shares, funded points and adjustments. Components already included in the total are not added again.',
    status: { Locked: 'Locked', Provisional: 'Provisional — not locked', Legacy: 'Legacy data — commission basis needs review', Unavailable: 'Commission data unavailable' },
    eligibility: { Eligible: 'The shop received the items and confirmed actuals, and is eligible for a share.', NotReceived: 'The shop has not received the items; WashGo receives the cancellation fee.', NotConfirmed: 'Actuals are not confirmed; the shop is not eligible.', RequiresReview: 'Insufficient evidence to determine the allocation; review required.' },
    fields: {
      base: 'Commission basis', rate: 'WashGo rate', commission: 'WashGo commission', afterCommission: 'Value after commission', payout: 'Merchant share',
      grossQuoted: 'Quoted storage fee', merchantQuoted: 'Quoted Merchant share', grossCollected: 'Storage fees collected', platformCommissionCollected: 'Recorded WashGo commission', merchantCollected: 'Recorded Merchant share', merchantSettled: 'Merchant share in paid settlements',
      fee: 'Cancellation fee due', paid: 'Cancellation fee collected/offset', outstanding: 'Cancellation fee outstanding', platformQuoted: 'Quoted WashGo share', platformCollected: 'Recorded WashGo share',
      storageFeeIncome: 'Storage fee income', cancellationFeeIncome: 'Cancellation fee income', storageFeeCommission: 'Storage fee commission', storageFeePlatformRevenue: 'WashGo storage fee revenue'
    }
  }
}
