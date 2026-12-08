import React, { useMemo, useState } from "react";
import { buildReceiptHtml } from "./couponUtils";
import "./CheckoutModal.css";

/**
 * Generates a deterministic 21x21 QR-style matrix with standard corner finder squares
 * for visual UPI payment preview (no real payment execution).
 */
function generateQrMatrix(seedText) {
  const size = 21;
  const grid = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (startRow, startCol) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[startRow + r][startCol + c] = isBorder || isInner;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;

      hash ^= (r * 31 + c * 17) & 0xff;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (hash >>> 0) % 2 === 0;
    }
  }

  return grid;
}

const CheckoutModal = ({
  isOpen,
  onClose,
  items,
  subtotal,
  appliedCoupon,
  discount,
  finalTotal,
}) => {
  const [downloadMessage, setDownloadMessage] = useState("");

  const orderMeta = useMemo(() => {
    const suffix = Math.floor(100000 + (finalTotal * 97 + items.length * 131) % 899999);
    const now = new Date();
    return {
      orderId: `SN-${now.getFullYear()}-${suffix}`,
      issuedAt: now.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    };
  }, [finalTotal, items.length]);

  const qrMatrix = useMemo(
    () => generateQrMatrix(`${orderMeta.orderId}|${finalTotal}|stitchnoor@upi`),
    [orderMeta.orderId, finalTotal]
  );

  if (!isOpen) return null;

  const receiptPayload = {
    orderId: orderMeta.orderId,
    issuedAt: orderMeta.issuedAt,
    items,
    subtotal,
    appliedCoupon,
    discount,
    finalTotal,
  };

  const handleDownloadReceipt = () => {
    const html = buildReceiptHtml(receiptPayload);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });

    if (typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `STITCH-NOOR-Receipt-${orderMeta.orderId}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL?.(url);
    }

    setDownloadMessage(`Receipt ${orderMeta.orderId} downloaded!`);
    setTimeout(() => setDownloadMessage(""), 3000);
  };

  const handlePrintReceipt = () => {
    const html = buildReceiptHtml(receiptPayload);
    const printWin = window.open("", "_blank", "width=760,height=700");
    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
      printWin.focus?.();
      printWin.print?.();
    }
  };

  return (
    <div
      className="checkout-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Payment Scanner and Order Receipt"
    >
      <div className="checkout-modal">
        <div className="checkout-modal-header">
          <div>
            <h2>Scan &amp; Pay — STITCH NOOR</h2>
            <p className="checkout-order-id">
              Order ID: <strong>{orderMeta.orderId}</strong> &bull; {orderMeta.issuedAt}
            </p>
          </div>
          <button
            type="button"
            className="checkout-close-btn"
            onClick={onClose}
            aria-label="Close payment modal"
          >
            ✕
          </button>
        </div>

        <div className="checkout-modal-body">
          {/* Default UPI QR Scanner Preview */}
          <div className="checkout-scanner-panel">
            <span className="scanner-badge">UPI QR SCANNER (PREVIEW)</span>

            <div className="scanner-qr-frame" aria-label="UPI Payment QR Code">
              <svg
                viewBox="0 0 21 21"
                className="scanner-qr-svg"
                shapeRendering="crispEdges"
              >
                <rect width="21" height="21" fill="#ffffff" />
                {qrMatrix.map((row, rIdx) =>
                  row.map((filled, cIdx) =>
                    filled ? (
                      <rect
                        key={`${rIdx}-${cIdx}`}
                        x={cIdx}
                        y={rIdx}
                        width="1"
                        height="1"
                        fill="#1a1a1a"
                      />
                    ) : null
                  )
                )}
              </svg>
              <div className="scanner-laser" aria-hidden="true" />
            </div>

            <div className="scanner-pay-info">
              <p className="scanner-amount">Payable: ₹{finalTotal.toFixed(2)}</p>
              <p className="scanner-upi">UPI ID: stitchnoor@upi</p>
              <p className="scanner-note">
                Scan with GPay, PhonePe, or Paytm. Static scanner preview — no live charge is processed.
              </p>
            </div>
          </div>

          {/* Live Cart Receipt Summary */}
          <div className="checkout-receipt-panel">
            <h3>Order Receipt Summary</h3>

            <div className="receipt-items-list">
              {items.map((item) => (
                <div key={item.id} className="receipt-item-row">
                  <div>
                    <p className="receipt-item-name">{item.name}</p>
                    <span className="receipt-item-meta">
                      Qty {item.quantity} × ₹{item.unitPrice}
                    </span>
                  </div>
                  <span className="receipt-item-total">₹{item.lineTotal.toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="receipt-breakdown">
              <div className="receipt-line">
                <span>Subtotal</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="receipt-line">
                <span>Shipping</span>
                <span>Free</span>
              </div>
              {appliedCoupon && (
                <div className="receipt-line receipt-discount">
                  <span>Coupon ({appliedCoupon.code})</span>
                  <span>-₹{discount.toFixed(2)}</span>
                </div>
              )}
              <div className="receipt-line receipt-grand-total">
                <span>Total Payable</span>
                <span>₹{finalTotal.toFixed(2)}</span>
              </div>
            </div>

            <div className="receipt-actions">
              <button
                type="button"
                className="receipt-download-btn"
                onClick={handleDownloadReceipt}
              >
                ⬇ Download Receipt
              </button>
              <button
                type="button"
                className="receipt-print-btn"
                onClick={handlePrintReceipt}
              >
                🖨 Print / Save PDF
              </button>
            </div>

            {downloadMessage && (
              <p className="receipt-download-status">{downloadMessage}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CheckoutModal;
