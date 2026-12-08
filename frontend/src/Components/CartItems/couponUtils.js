/**
 * Available bundle promo coupons tailored to STITCH NOOR product pricing.
 */
export const COUPONS = {
  BUY2FOR99: {
    code: "BUY2FOR99",
    title: "Buy Any 2 for ₹99",
    description: "Get any 2 items in your cart for a flat ₹99.",
    minItems: 2,
    bundlePrice: 99,
  },
  BUY3FOR149: {
    code: "BUY3FOR149",
    title: "Buy Any 3 for ₹149",
    description: "Get any 3 items in your cart for a flat ₹149.",
    minItems: 3,
    bundlePrice: 149,
  },
};

/**
 * Extracts active cart line items and computes subtotal, coupon discount, and final total.
 */
export function calculateCartTotals(allProducts = [], cartItems = {}, promoCode = "") {
  const items = [];
  const unitPrices = [];
  let subtotal = 0;
  let totalQuantity = 0;

  for (const product of allProducts) {
    const qty = Number(cartItems[product.id]) || 0;
    if (qty > 0) {
      const unitPrice = Number(product.new_price) || 0;
      const lineTotal = roundCurrency(unitPrice * qty);
      items.push({
        id: product.id,
        name: product.name,
        category: product.category || "",
        image: product.image || "",
        unitPrice,
        quantity: qty,
        lineTotal,
      });
      subtotal += lineTotal;
      totalQuantity += qty;
      for (let i = 0; i < qty; i += 1) {
        unitPrices.push(unitPrice);
      }
    }
  }

  subtotal = roundCurrency(subtotal);

  const normalizedCode = String(promoCode || "").trim().toUpperCase();
  if (!normalizedCode) {
    return {
      items,
      totalQuantity,
      subtotal,
      appliedCoupon: null,
      discount: 0,
      finalTotal: subtotal,
      couponError: "",
    };
  }

  const coupon = COUPONS[normalizedCode];
  if (!coupon) {
    return {
      items,
      totalQuantity,
      subtotal,
      appliedCoupon: null,
      discount: 0,
      finalTotal: subtotal,
      couponError: "Invalid promo code. Try BUY2FOR99 or BUY3FOR149.",
    };
  }

  if (totalQuantity < coupon.minItems) {
    const needed = coupon.minItems - totalQuantity;
    return {
      items,
      totalQuantity,
      subtotal,
      appliedCoupon: null,
      discount: 0,
      finalTotal: subtotal,
      couponError: `Add ${needed} more item${needed > 1 ? "s" : ""} to apply ${coupon.code} (${coupon.title}).`,
    };
  }

  // Apply bundle price to the highest-priced eligible items so the shopper gets the best savings
  const sortedDesc = unitPrices.slice().sort((a, b) => b - a);
  const bundleOriginalSum = sortedDesc
    .slice(0, coupon.minItems)
    .reduce((sum, price) => sum + price, 0);

  const discount = roundCurrency(Math.max(0, bundleOriginalSum - coupon.bundlePrice));
  const finalTotal = roundCurrency(Math.max(0, subtotal - discount));

  return {
    items,
    totalQuantity,
    subtotal,
    appliedCoupon: coupon,
    discount,
    finalTotal,
    couponError: "",
  };
}

function roundCurrency(value) {
  return Math.round(Number(value) * 100) / 100;
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates a self-contained printable/downloadable HTML receipt from real cart data.
 */
export function buildReceiptHtml({
  orderId,
  issuedAt,
  items,
  subtotal,
  appliedCoupon,
  discount,
  finalTotal,
}) {
  const rows = items
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.name)}</td>
        <td style="text-align:center;">${item.quantity}</td>
        <td style="text-align:right;">₹${item.unitPrice.toFixed(2)}</td>
        <td style="text-align:right;">₹${item.lineTotal.toFixed(2)}</td>
      </tr>`
    )
    .join("");

  const discountRow = appliedCoupon
    ? `
      <tr class="discount-row">
        <td colspan="3">Coupon (${escapeHtml(appliedCoupon.code)} — ${escapeHtml(appliedCoupon.title)})</td>
        <td style="text-align:right;">-₹${discount.toFixed(2)}</td>
      </tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>STITCH NOOR Receipt - ${escapeHtml(orderId)}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; background: #faf8f6; color: #1a1a1a; margin: 0; padding: 32px 16px; }
    .receipt { max-width: 640px; margin: 0 auto; background: #fff; border: 1px solid #e6dfd8; border-radius: 14px; padding: 28px; box-shadow: 0 8px 24px rgba(0,0,0,0.06); }
    .brand { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #d97d54; padding-bottom: 16px; margin-bottom: 18px; }
    .brand h1 { margin: 0; font-size: 24px; letter-spacing: 1.5px; }
    .brand p { margin: 4px 0 0; color: #6b6460; font-size: 13px; }
    .meta { text-align: right; font-size: 13px; color: #444; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px; }
    th { text-align: left; padding: 10px 8px; border-bottom: 1px solid #ddd; color: #555; font-size: 12px; text-transform: uppercase; }
    td { padding: 10px 8px; border-bottom: 1px solid #f0ece8; }
    .discount-row td { color: #1e7e34; font-weight: 600; }
    .totals { margin-top: 12px; border-top: 2px solid #1a1a1a; padding-top: 12px; }
    .total-line { display: flex; justify-content: space-between; margin: 6px 0; font-size: 14px; }
    .total-final { font-size: 18px; font-weight: 700; margin-top: 10px; color: #1a1a1a; }
    .footer { margin-top: 24px; padding-top: 14px; border-top: 1px dashed #ccc; font-size: 12px; color: #666; text-align: center; }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="brand">
      <div>
        <h1>STITCH NOOR</h1>
        <p>Official Order Payment Receipt</p>
      </div>
      <div class="meta">
        <div><strong>Order ID:</strong> ${escapeHtml(orderId)}</div>
        <div><strong>Date:</strong> ${escapeHtml(issuedAt)}</div>
        <div><strong>Payment:</strong> UPI QR Scanner (Preview)</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th style="text-align:center;">Qty</th>
          <th style="text-align:right;">Price</th>
          <th style="text-align:right;">Total</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
        ${discountRow}
      </tbody>
    </table>

    <div class="totals">
      <div class="total-line"><span>Subtotal</span><span>₹${subtotal.toFixed(2)}</span></div>
      <div class="total-line"><span>Shipping Fee</span><span>Free</span></div>
      ${
        appliedCoupon
          ? `<div class="total-line" style="color:#1e7e34;"><span>Coupon Discount (${escapeHtml(appliedCoupon.code)})</span><span>-₹${discount.toFixed(2)}</span></div>`
          : ""
      }
      <div class="total-line total-final"><span>Total Payable</span><span>₹${finalTotal.toFixed(2)}</span></div>
    </div>

    <div class="footer">
      Thank you for shopping with STITCH NOOR! Keep this receipt for your order reference.
    </div>
  </div>
</body>
</html>`;
}
