import React, { useState } from 'react'
import { api, code, date, Modal, useApp } from './core'

export default function Advance({ l }) {
  const { act, busy } = useApp()
  const [preview, set] = useState(null)
  const close = () => set(null)
  return (
    <>
      <button
        className="btn light"
        disabled={busy}
        onClick={() =>
          act(async () => {
            set(await api('advance', { lot: l.lot, preview: true }))
          }, '')
        }
      >
        Demo · {l.paused ? 'Tua tới hạn kiểm duyệt' : 'Tua tới mốc tiếp theo'}
      </button>
      {preview && (
        <Modal title={'Tua riêng phiên ' + code(l.lot)} close={close}>
          <p>
            Đưa hạn <b>{date(preview.next)}</b> về hiện tại. Các phiên khác giữ nguyên lịch.
          </p>
          <div className="notice">
            <b>Chỉ áp dụng cho {code(l.lot)}</b>
            <p>
              Không thể hoàn tác. Người chưa mở giá hoặc chưa thanh toán trong phiên này có thể mất
              cọc.
            </p>
          </div>
          <div className="impactList">
            {preview.affected.map((item) => (
              <div key={item.lot}>
                <b>
                  {code(item.lot)} · {item.title}
                </b>
                <p>{item.steps.join(' → ')}</p>
                <small>
                  Đã mở {item.opened}/{item.bids} giá
                </small>
              </div>
            ))}
          </div>
          <div className="between">
            <button className="btn light" onClick={close}>
              Giữ nguyên
            </button>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => {
                close()
                act(
                  () => api('advance', { lot: l.lot, token: preview.token }),
                  'Đã tua riêng phiên ' + code(l.lot),
                )
              }}
            >
              Xác nhận tua
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
