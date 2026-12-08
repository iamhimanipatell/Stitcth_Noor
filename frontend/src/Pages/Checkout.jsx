import React, { useContext, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShopContext } from '../Context/ShopContext';
import { buildReceiptHtml, calculateCartTotals } from '../Components/CartItems/couponUtils';
import CouponSection from '../Components/CartItems/CouponSection';
import './CSS/Checkout.css';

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

const PAYMENT_OPTIONS = [
  { id: 'qr', label: 'QR Scanner / UPI' },
  { id: 'card', label: 'Card (Preview)' },
  { id: 'cod', label: 'Cash on Delivery' },
];

const Checkout = () => {
  const {
    all_product,
    cartItems,
    appliedPromoCode = '',
    setAppliedPromoCode,
  } = useContext(ShopContext);

  const [localPromo, setLocalPromo] = useState(appliedPromoCode);
  const effectiveAppliedCode = setAppliedPromoCode ? appliedPromoCode : localPromo;
  const updateAppliedCode = (code) => {
    if (setAppliedPromoCode) setAppliedPromoCode(code);
    setLocalPromo(code);
  };

  const [promoInput, setPromoInput] = useState(effectiveAppliedCode);
  const [attemptedCode, setAttemptedCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('qr');
  const [downloadStatus, setDownloadStatus] = useState('');

  const totals = useMemo(
    () => calculateCartTotals(all_product, cartItems, effectiveAppliedCode),
    [all_product, cartItems, effectiveAppliedCode]
  );

  const feedbackTotals = useMemo(() => {
    if (!attemptedCode) return totals;
    return calculateCartTotals(all_product, cartItems, attemptedCode);
  }, [all_product, cartItems, attemptedCode, totals]);

  const orderMeta = useMemo(() => {
    const suffix = Math.floor(
      100000 + ((totals.finalTotal * 97 + totals.items.length * 131) % 899999)
    );
    const now = new Date();
    return {
      orderId: `SN-${now.getFullYear()}-${suffix}`,
      issuedAt: now.toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    };
  }, [totals.finalTotal, totals.items.length]);

  const qrMatrix = useMemo(
    () => generateQrMatrix(`${orderMeta.orderId}|${totals.finalTotal}|stitchnoor@upi`),
    [orderMeta.orderId, totals.finalTotal]
  );

  const applyPromoCode = (rawCode) => {
    const code = String(rawCode || '').trim().toUpperCase();
    setPromoInput(code);

    if (!code) {
      updateAppliedCode('');
      setAttemptedCode('');
      return;
    }

    const preview = calculateCartTotals(all_product, cartItems, code);
    if (preview.appliedCoupon) {
      updateAppliedCode(code);
      setAttemptedCode('');
    } else {
      setAttemptedCode(code);
    }
  };

  const handlePromoSubmit = (e) => {
    e.preventDefault();
    applyPromoCode(promoInput);
  };

  const handleRemoveCoupon = () => {
    updateAppliedCode('');
    setAttemptedCode('');
    setPromoInput('');
  };

  const activeMethodLabel =
    PAYMENT_OPTIONS.find((opt) => opt.id === paymentMethod)?.label || 'QR Scanner / UPI';

  const receiptPayload = {
    orderId: orderMeta.orderId,
    issuedAt: orderMeta.issuedAt,
    paymentMethod: activeMethodLabel,
    items: totals.items,
    subtotal: totals.subtotal,
    appliedCoupon: totals.appliedCoupon,
    discount: totals.discount,
    finalTotal: totals.finalTotal,
  };

  const handleDownloadReceipt = () => {
    const html = buildReceiptHtml(receiptPayload);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });

    if (typeof URL.createObjectURL === 'function') {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `STITCH-NOOR-Receipt-${orderMeta.orderId}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL?.(url);
    }

    setDownloadStatus(`Receipt ${orderMeta.orderId} downloaded!`);
    setTimeout(() => setDownloadStatus(''), 3000);
  };

  const handlePrintReceipt = () => {
    const html = buildReceiptHtml(receiptPayload);
    const printWin = window.open('', '_blank', 'width=760,height=700');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
      printWin.focus?.();
      printWin.print?.();
    }
  };

  if (totals.totalQuantity === 0) {
    return (
      <div className="checkout-page checkout-empty">
        <h1>Checkout Page</h1>
        <p>Your cart is currently empty. Add products before checking out.</p>
        <Link to="/" className="checkout-back-link">
          ← Continue Shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <div className="checkout-topbar">
        <div>
          <h1>STITCH NOOR — Checkout</h1>
          <p className="checkout-meta">
            Order ID: <strong>{orderMeta.orderId}</strong> &bull; {orderMeta.issuedAt}
          </p>
        </div>
        <Link to="/cart" className="checkout-back-link">
          ← Back to Cart
        </Link>
      </div>

      <div className="checkout-grid">
        {/* Left: Payment Options with Default Scanner */}
        <section className="checkout-card" aria-label="Payment Options">
          <h2>Choose Payment Option</h2>

          <div className="checkout-payment-tabs" role="tablist">
            {PAYMENT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={paymentMethod === opt.id}
                className={`checkout-tab-btn ${paymentMethod === opt.id ? 'is-active' : ''}`}
                onClick={() => setPaymentMethod(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {paymentMethod === 'qr' && (
            <div className="checkout-scanner-box">
              <span className="scanner-badge">DEFAULT PAYMENT SCANNER (PREVIEW)</span>
              <div className="scanner-qr-frame" aria-label="Payment QR Scanner">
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

              <p className="scanner-amount">Total Payable: ${totals.finalTotal.toFixed(2)}</p>
              <p className="scanner-upi">Merchant ID: stitchnoor@upi</p>
              <p className="scanner-note">
                Scan this QR code with any payment app. Static preview only — no live payment is executed.
              </p>
            </div>
          )}

          {paymentMethod === 'card' && (
            <div className="checkout-alt-payment">
              <h3>Credit / Debit Card (Preview)</h3>
              <p>
                Card checkout preview for <strong>${totals.finalTotal.toFixed(2)}</strong>. No real card charge will be processed.
              </p>
              <div className="checkout-card-preview">
                <input type="text" placeholder="Card Number (e.g. 4242 •••• •••• 4242)" readOnly />
                <div className="checkout-card-row">
                  <input type="text" placeholder="MM / YY" readOnly />
                  <input type="text" placeholder="CVV" readOnly />
                </div>
              </div>
            </div>
          )}

          {paymentMethod === 'cod' && (
            <div className="checkout-alt-payment">
              <h3>Cash on Delivery (Preview)</h3>
              <p>
                Pay <strong>${totals.finalTotal.toFixed(2)}</strong> upon delivery. Download your order receipt below for reference.
              </p>
            </div>
          )}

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
          {downloadStatus && <p className="receipt-download-status">{downloadStatus}</p>}
        </section>

        {/* Right: Order Summary + Clickable Coupons on Final Checkout Page */}
        <section className="checkout-card" aria-label="Order Summary and Coupons">
          <h2>Order Summary ({totals.totalQuantity} items)</h2>

          <div className="receipt-items-list">
            {totals.items.map((item) => (
              <div key={item.id} className="receipt-item-row">
                <div>
                  <p className="receipt-item-name">{item.name}</p>
                  <span className="receipt-item-meta">
                    Qty {item.quantity} × ${item.unitPrice.toFixed(2)}
                  </span>
                </div>
                <span className="receipt-item-total">${item.lineTotal.toFixed(2)}</span>
              </div>
            ))}
          </div>

          <div className="receipt-breakdown">
            <div className="receipt-line">
              <span>Subtotal</span>
              <span>${totals.subtotal.toFixed(2)}</span>
            </div>
            <div className="receipt-line">
              <span>Shipping Fee</span>
              <span>Free</span>
            </div>
            {totals.appliedCoupon && (
              <div className="receipt-line receipt-discount">
                <span>
                  Coupon ({totals.appliedCoupon.code})
                  <button
                    type="button"
                    className="cartitems-coupon-remove"
                    onClick={handleRemoveCoupon}
                  >
                    Remove
                  </button>
                </span>
                <span>-${totals.discount.toFixed(2)}</span>
              </div>
            )}
            <div className="receipt-line receipt-grand-total">
              <span>Total Payable</span>
              <span>${totals.finalTotal.toFixed(2)}</span>
            </div>
          </div>

          <div className="checkout-coupon-wrapper">
            <CouponSection
              promoInput={promoInput}
              onPromoInputChange={setPromoInput}
              onSubmitPromo={handlePromoSubmit}
              onApplyCoupon={applyPromoCode}
              onRemoveCoupon={handleRemoveCoupon}
              appliedCoupon={totals.appliedCoupon}
              discount={totals.discount}
              couponError={feedbackTotals.couponError}
              totalQuantity={totals.totalQuantity}
            />
          </div>
        </section>
      </div>
    </div>
  );
};

export default Checkout;
