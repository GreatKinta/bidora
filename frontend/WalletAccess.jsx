import React from 'react'
import { useApp, money } from './core'
export default function WalletAccess({ manage }) {
  const { me, go } = useApp()
  return (
    <section className="panel stack">
      <div className="between">
        {!me.admin && (
          <>
            <div>
              <small>Số dư khả dụng</small>
              <h3>{money(me.walletInfo.vnd)} ₫</h3>
            </div>
            <div>
              <small>Có thể nhận từ hợp đồng</small>
              <h3>{money(me.balance)} ₫</h3>
            </div>
          </>
        )}
        <button className="btn dark" onClick={manage || (() => go('account/wallet'))}>
          {!me.bank.hasPin
            ? 'Tạo PIN giao dịch'
            : me.bank.sepay
              ? me.admin
                ? 'Đối soát & Chi trả SePay'
                : 'Nạp / rút SePay'
              : me.admin
                ? 'Duyệt nạp / rút'
                : 'Nạp / rút VNĐ'}
        </button>
      </div>
      <small>
        VNĐ mô phỏng · Hệ thống trả phí mạng.{' '}
        {me.bank.pending > 0 ? 'Đang xử lý yêu cầu #' + me.bank.pending : ''}
      </small>
    </section>
  )
}
