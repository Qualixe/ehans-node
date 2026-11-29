'use client';

import type { PanelOrderRow } from '@ehans/shared';
import { SmsBox } from '../sms-box';
import { fmtPhone, Modal } from './panel-ui';

/** Orders list → "Send SMS": the order's SMS history and a message to the customer. */
export function SmsModal({
  order,
  manage,
  onClose,
}: {
  order: PanelOrderRow;
  manage: boolean;
  onClose: () => void;
}) {
  return (
    <Modal
      title={`SMS · #${order.number}`}
      subtitle={`${order.customerName} · ${fmtPhone(order.phone)}`}
      onClose={onClose}
      footer={
        <>
          <span className="flex-1" />
          <button type="button" className="admin-btn-secondary" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <SmsBox number={order.number} phone={order.phone} manage={manage} />
    </Modal>
  );
}
