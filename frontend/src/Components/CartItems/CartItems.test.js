import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import CartItems from "./CartItems";
import Checkout from "../../Pages/Checkout";
import { ShopContext } from "../../Context/ShopContext";
import { calculateCartTotals, buildReceiptHtml } from "./couponUtils";

const mockNavigate = jest.fn();

jest.mock(
  "react-router-dom",
  () => ({
    useNavigate: () => mockNavigate,
    Link: ({ to, children, ...rest }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  }),
  { virtual: true }
);

const sampleProducts = [
  { id: 1, name: "Basic Beige Co-ord", category: "women", image: "p1.jpg", new_price: 100, old_price: 150 },
  { id: 2, name: "Hot Vibe Jacket", category: "women", image: "p2.jpg", new_price: 100, old_price: 150 },
  { id: 12, name: "Black Dress", category: "women", image: "p12.jpg", new_price: 100, old_price: 150 },
];

describe("couponUtils", () => {
  test("calculates BUY2FOR100 and BUY3FOR280 discounts and rejects insufficient items", () => {
    const twoItems = calculateCartTotals(sampleProducts, { 1: 1, 2: 1 }, "BUY2FOR100");
    expect(twoItems.subtotal).toBe(200);
    expect(twoItems.discount).toBe(100);
    expect(twoItems.finalTotal).toBe(100);

    const threeItems = calculateCartTotals(sampleProducts, { 1: 1, 2: 1, 12: 1 }, "BUY3FOR280");
    expect(threeItems.subtotal).toBe(300);
    expect(threeItems.discount).toBe(20);
    expect(threeItems.finalTotal).toBe(280);

    const ineligible = calculateCartTotals(sampleProducts, { 1: 1, 2: 1 }, "BUY3FOR280");
    expect(ineligible.appliedCoupon).toBeNull();
    expect(ineligible.couponError).toMatch(/don't have enough items/i);
  });

  test("buildReceiptHtml embeds actual items, coupon, and dollar totals", () => {
    const html = buildReceiptHtml({
      orderId: "SN-2026-123456",
      issuedAt: "08 Dec 2026",
      items: [{ id: 12, name: "Black Dress", quantity: 1, unitPrice: 100, lineTotal: 100 }],
      subtotal: 200,
      appliedCoupon: { code: "BUY2FOR100", title: "Buy 2 for $100" },
      discount: 100,
      finalTotal: 100,
    });

    expect(html).toContain("SN-2026-123456");
    expect(html).toContain("Black Dress");
    expect(html).toContain("BUY2FOR100");
    expect(html).toContain("$100.00");
  });
});

describe("CartItems and Checkout page", () => {
  beforeEach(() => {
    mockNavigate.mockClear();
  });

  test("shows coupons in CartItems, blocks ineligible coupon click, and navigates to /checkout", () => {
    render(
      <ShopContext.Provider
        value={{
          all_product: sampleProducts,
          cartItems: { 1: 1, 2: 1, 12: 0 },
          removeFromCart: jest.fn(),
        }}
      >
        <CartItems />
      </ShopContext.Provider>
    );

    const applyButtons = screen.getAllByRole("button", { name: "Apply" });
    // Click BUY3FOR280 when only 2 items are in cart
    fireEvent.click(applyButtons[1]);
    expect(screen.getByText(/don't have enough items in your cart/i)).toBeInTheDocument();

    // Click BUY2FOR100 when 2 items are in cart
    fireEvent.click(applyButtons[0]);
    expect(screen.getByRole("button", { name: /Applied/i })).toBeInTheDocument();
    expect(screen.getByText(/You saved \$100\.00/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /proceed to checkout/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/checkout");
  });

  test("renders Checkout page with QR scanner, payment tabs, coupons, and receipt download", () => {
    const createObjectUrlSpy = jest.fn(() => "blob:mock-receipt");
    URL.createObjectURL = createObjectUrlSpy;
    URL.revokeObjectURL = jest.fn();

    render(
      <ShopContext.Provider
        value={{
          all_product: sampleProducts,
          cartItems: { 1: 1, 2: 1, 12: 1 },
          appliedPromoCode: "BUY3FOR280",
          setAppliedPromoCode: jest.fn(),
        }}
      >
        <Checkout />
      </ShopContext.Provider>
    );

    expect(screen.getByText(/STITCH NOOR — Checkout/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Payment QR Scanner/i)).toBeInTheDocument();
    expect(screen.getByText(/Total Payable: \$280\.00/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Applied/i })).toBeInTheDocument();

    // Switch payment option tab
    fireEvent.click(screen.getByRole("tab", { name: /Card \(Preview\)/i }));
    expect(screen.getByText(/Credit \/ Debit Card \(Preview\)/i)).toBeInTheDocument();

    // Download receipt from actual data
    fireEvent.click(screen.getByRole("button", { name: /Download Receipt/i }));
    expect(createObjectUrlSpy).toHaveBeenCalled();
    expect(screen.getByText(/Receipt SN-.* downloaded!/i)).toBeInTheDocument();
  });
});
