import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import AiAssistant from "./AiAssistant";
import { classifyRgbPixel } from "./visualAnalyzer";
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
  {
    id: 19,
    name: "Formal Shirt In Blue",
    category: "men",
    image: "formal_blue.jpg",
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

  test("uploads outfit photo without showing filename and displays clean similar matches", async () => {
    URL.createObjectURL = jest.fn(() => "blob:uploaded-outfit");
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            reply: "Similar matches from STITCH NOOR:",
            recommendations: [mockProducts[1]],
          }),
      })
    );

    render(
      <ShopContext.Provider value={{ all_product: mockProducts, addToCart }}>
        <AiAssistant />
      </ShopContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /open ai fashion shopping assistant/i }));

    // Select "Men" category pill before uploading photo
    fireEvent.click(screen.getByRole("button", { name: "Men" }));

    const fileInput = screen.getByLabelText(/upload outfit photo input/i);
    const fakePhoto = new File(["binary-image"], "Shawn_Mendes_Personal.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [fakePhoto] } });

    await waitFor(() => {
      expect(screen.getByText(/Similar matches from STITCH NOOR:/i)).toBeInTheDocument();
    });

    const [, fetchOpts] = global.fetch.mock.calls[0];
    expect(fetchOpts.body.get("selectedCategory")).toBe("men");

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/ai-assistant/visual-search"),
      expect.objectContaining({ method: "POST" })
    );
    expect(screen.getByAltText(/uploaded outfit inspiration/i)).toBeInTheDocument();
    expect(screen.queryByText(/Shawn_Mendes_Personal/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Black Dress")).not.toBeInTheDocument();
    expect(screen.getByText("Formal Shirt In Blue")).toBeInTheDocument();
  });

  test("clicking Men pill refreshes photo matches strictly to men products", async () => {
    URL.createObjectURL = jest.fn(() => "blob:uploaded-outfit");
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            reply: "Similar matches from STITCH NOOR:",
            recommendations: [mockProducts[1]], // even if backend returned women's item
          }),
      })
    );

    render(
      <ShopContext.Provider value={{ all_product: mockProducts, addToCart }}>
        <AiAssistant />
      </ShopContext.Provider>
    );

    fireEvent.click(screen.getByRole("button", { name: /open ai fashion shopping assistant/i }));
    const fileInput = screen.getByLabelText(/upload outfit photo input/i);
    const fakePhoto = new File(["binary-image"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [fakePhoto] } });

    await waitFor(() => {
      expect(screen.getByText("Black Dress")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Men" }));

    await waitFor(() => {
      expect(screen.getByText("Formal Shirt In Blue")).toBeInTheDocument();
    });
  });

  test("classifyRgbPixel classifies dominant clothing colors accurately", () => {
    expect(classifyRgbPixel(15, 15, 18)).toBe("black");
    expect(classifyRgbPixel(245, 245, 245)).toBe("white");
    expect(classifyRgbPixel(30, 80, 200)).toBe("blue");
    expect(classifyRgbPixel(210, 195, 170)).toBe("beige");
  });
});
