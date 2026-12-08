import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import CartItems from "./CartItems";
import { ShopContext } from "../../Context/ShopContext";
import { calculateCartTotals, buildReceiptHtml } from "./couponUtils";

const sampleProducts = [
  { id: 1, name: "Basic Beige Co-ord", category: "women", image: "p1.jpg", new_price: 50, old_price: 80.5 },
  { id: 2, name: "Hot Vibe Jacket", category: "women", image: "p2.jpg", new_price: 85, old_price: 120.5 },
  { id: 12, name: "Black Dress", category: "women", image: "p12.jpg", new_price: 85, old_price: 120.5 },
];

describe("couponUtils", () => {
  test("calculates BUY2FOR99 and BUY3FOR149 discounts from real cart prices", () => {
    const twoItems = calculateCartTotals(sampleProducts, { 2: 1, 12: 1 }, "BUY2FOR99");
    expect(twoItems.subtotal).toBe(170);
    expect(twoItems.discount).toBe(71);
    expect(twoItems.finalTotal).toBe(99);

    const threeItems = calculateCartTotals(sampleProducts, { 1: 1, 2: 1, 12: 1 }, "BUY3FOR149");
    expect(threeItems.subtotal).toBe(220);
    expect(threeItems.discount).toBe(71);
    expect(threeItems.finalTotal).toBe(149);

    const ineligible = calculateCartTotals(sampleProducts, { 2: 1, 12: 1 }, "BUY3FOR149");
    expect(ineligible.appliedCoupon).toBeNull();
    expect(ineligible.couponError).toMatch(/Add 1 more item/i);
  });

  test("buildReceiptHtml embeds actual items, coupon, and totals", () => {
    const html = buildReceiptHtml({
      orderId: "SN-2026-123456",
      issuedAt: "08 Dec 2026",
      items: [{ id: 12, name: "Black Dress", quantity: 1, unitPrice: 85, lineTotal: 85 }],
      subtotal: 170,
      appliedCoupon: { code: "BUY2FOR99", title: "Buy Any 2 for ₹99" },
      discount: 71,
      finalTotal: 99,
    });

    expect(html).toContain("SN-2026-123456");
    expect(html).toContain("Black Dress");
    expect(html).toContain("BUY2FOR99");
    expect(html).toContain("₹99.00");
  });
});

describe("CartItems coupons and payment scanner", () => {
  test("applies BUY2FOR99 coupon, opens UPI QR scanner modal, and downloads receipt", () => {
    const createObjectUrlSpy = jest.fn(() => "blob:mock-receipt");
    const revokeObjectUrlSpy = jest.fn();
    URL.createObjectURL = createObjectUrlSpy;
    URL.revokeObjectURL = revokeObjectUrlSpy;

    render(
      <ShopContext.Provider
        value={{
          all_product: sampleProducts,
          cartItems: { 1: 0, 2: 1, 12: 1 },
          removeFromCart: jest.fn(),
        }}
      >
        <CartItems />
      </ShopContext.Provider>
    );

    expect(screen.getAllByText("₹170.00").length).toBeGreaterThanOrEqual(2);

    // Apply BUY2FOR99 via promo input
    fireEvent.change(screen.getByLabelText("Promo code"), {
      target: { value: "buy2for99" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    expect(screen.getByText(/you saved ₹71\.00/i)).toBeInTheDocument();
    expect(screen.getByText("₹99.00")).toBeInTheDocument();

    // Proceed to Checkout -> UPI QR Scanner + Receipt
    fireEvent.click(screen.getByRole("button", { name: /proceed to checkout/i }));

    expect(screen.getByRole("dialog", { name: /payment scanner and order receipt/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/upi payment qr code/i)).toBeInTheDocument();
    expect(screen.getByText(/Payable: ₹99\.00/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /download receipt/i }));
    expect(createObjectUrlSpy).toHaveBeenCalled();
    expect(screen.getByText(/Receipt SN-.* downloaded!/i)).toBeInTheDocument();
  });
});
