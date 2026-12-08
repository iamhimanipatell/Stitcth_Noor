import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AiAssistant from "./AiAssistant";
import { ShopContext } from "../../Context/ShopContext";

const mockNavigate = jest.fn();

jest.mock(
  "react-router-dom",
  () => ({
    useNavigate: () => mockNavigate,
  }),
  { virtual: true }
);

const mockProducts = [
  {
    id: 1,
    name: "Basic Beige Co-ord",
    category: "women",
    image: "beige.jpg",
    new_price: 50,
    old_price: 80.5,
  },
  {
    id: 12,
    name: "Black Dress",
    category: "women",
    image: "black_dress.jpg",
    new_price: 85,
    old_price: 120.5,
  },
];

describe("AiAssistant", () => {
  const addToCart = jest.fn();

  beforeEach(() => {
    addToCart.mockClear();
    mockNavigate.mockClear();
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            reply: "Here are top date night picks from STITCH NOOR under ₹2,000:",
            recommendations: [mockProducts[1]],
          }),
      })
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("opens assistant drawer, sends prompt, and renders product card with Add to Cart", async () => {
    render(
      <ShopContext.Provider value={{ all_product: mockProducts, addToCart }}>
        <AiAssistant />
      </ShopContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /open ai fashion shopping assistant/i }));

    expect(screen.getByRole("heading", { name: /NOOR AI Stylist/i })).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Suggest an outfit for a date night under ₹2,000/i));

    await waitFor(() => {
      expect(screen.getByText(/Here are top date night picks/i)).toBeInTheDocument();
    });

    expect(screen.getByText("Black Dress")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /\+ Cart/i }));
    expect(addToCart).toHaveBeenCalledWith(12);
    expect(screen.getByText(/Added ✓/i)).toBeInTheDocument();
  });
});
