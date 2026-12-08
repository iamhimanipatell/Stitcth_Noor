const test = require("node:test");
const assert = require("node:assert/strict");
const {
  mergeProductCatalog,
  extractIntent,
  recommendFromCatalog,
  generateFashionResponse,
  generateVisualSearchResponse,
} = require("./aiAssistant");

const SAMPLE_CATALOG = [
  { id: 1, name: "Basic Beige Co-ord", category: "women", new_price: 50, old_price: 80.5 },
  { id: 2, name: "Hot Vibe Jacket", category: "women", new_price: 85, old_price: 120.5 },
  { id: 6, name: "Sleek Body Suit", category: "women", new_price: 85, old_price: 120.5 },
  { id: 12, name: "Black Dress", category: "women", new_price: 85, old_price: 120.5 },
  { id: 14, name: "White Inidan Kurta", category: "men", new_price: 85, old_price: 120.5 },
  { id: 19, name: "Formal Shirt In Blue", category: "men", new_price: 85, old_price: 120.5 },
  { id: 21, name: "Denim Bomber Jacket", category: "men", new_price: 85, old_price: 120.5 },
  { id: 27, name: "SunFlower Winter Wear", category: "kid", new_price: 85, old_price: 120.5 },
  { id: 29, name: "Elegant Pearl White Jacket", category: "kid", new_price: 85, old_price: 120.5 },
];

test("mergeProductCatalog deduplicates by id and prefers database entries", () => {
  const merged = mergeProductCatalog(
    [{ id: 1, name: "DB Updated Beige Co-ord", category: "women", new_price: 45, old_price: 80 }],
    [
      { id: 1, name: "Local Co-ord", category: "women", new_price: 50, old_price: 80 },
      { id: 2, name: "Hot Vibe Jacket", category: "women", new_price: 85, old_price: 120 },
    ]
  );

  assert.equal(merged.length, 2);
  assert.equal(merged.find((p) => p.id === 1).name, "DB Updated Beige Co-ord");
});

test("recommends date night outfits under ₹2,000 from catalog", async () => {
  const result = await generateFashionResponse({
    message: "Suggest an outfit for a date night under ₹2,000.",
    clientProducts: SAMPLE_CATALOG,
  });

  assert.equal(result.mode, "smart-catalog");
  assert.ok(result.recommendations.length > 0);
  assert.ok(result.recommendations.every((p) => p.new_price <= 2000));
  const names = result.recommendations.map((p) => p.name);
  assert.ok(names.includes("Black Dress") || names.includes("Sleek Body Suit"));
});

test("filters accurately by category (men) and occasion (formal)", async () => {
  const result = await generateFashionResponse({
    message: "Formal shirt for men",
    clientProducts: SAMPLE_CATALOG,
  });

  assert.ok(result.recommendations.length > 0);
  assert.ok(result.recommendations.every((p) => p.category === "men"));
  assert.equal(result.recommendations[0].name, "Formal Shirt In Blue");
});

test("handles impossible budget honestly without fabricating prices", async () => {
  const result = await generateFashionResponse({
    message: "Suggest a dress under ₹10",
    clientProducts: SAMPLE_CATALOG,
  });

  assert.match(result.reply, /under ₹10/i);
  assert.ok(result.recommendations.length > 0);
  assert.ok(result.recommendations.every((p) => p.new_price >= 50));
});

test("uses conversation history for follow-up refinements", () => {
  const intent = extractIntent("under ₹60", [
    { role: "user", content: "Suggest something for women" },
  ]);

  assert.equal(intent.category, "women");
  assert.equal(intent.maxBudget, 60);

  const res = recommendFromCatalog(SAMPLE_CATALOG, intent, 4);
  assert.equal(res.recommendations.length, 1);
  assert.equal(res.recommendations[0].name, "Basic Beige Co-ord");
});

test("visual search ignores filenames and matches pixel color features cleanly", async () => {
  const blackLook = await generateVisualSearchResponse({
    imageBuffer: Buffer.from("photo-one-bytes"),
    mimeType: "image/jpeg",
    visualFeatures: { colors: ["black"], brightness: "dark" },
    clientProducts: SAMPLE_CATALOG,
  });

  const blueLook = await generateVisualSearchResponse({
    imageBuffer: Buffer.from("photo-two-bytes"),
    mimeType: "image/jpeg",
    visualFeatures: { colors: ["blue"], brightness: "medium" },
    clientProducts: SAMPLE_CATALOG,
  });

  assert.equal(blackLook.mode, "vision-pixel");
  assert.equal(blackLook.reply, "Similar matches from STITCH NOOR:");
  assert.equal(blackLook.recommendations[0].name, "Black Dress");

  assert.equal(blueLook.recommendations[0].name, "Formal Shirt In Blue");
  // Same response never mixes men, women, and kid categories
  const blueCats = new Set(blueLook.recommendations.map((p) => p.category));
  assert.equal(blueCats.size, 1);

  const menLocked = await generateVisualSearchResponse({
    imageBuffer: Buffer.from("photo-one-bytes"),
    mimeType: "image/jpeg",
    selectedCategory: "men",
    visualFeatures: { colors: ["black"], brightness: "dark" },
    clientProducts: SAMPLE_CATALOG,
  });
  assert.ok(menLocked.recommendations.every((p) => p.category === "men"));

  assert.notEqual(
    blackLook.recommendations.map((p) => p.id).join(","),
    blueLook.recommendations.map((p) => p.id).join(",")
  );
  assert.doesNotMatch(blackLook.reply, /GEMINI_API_KEY|Render|API/i);
});

test("visual search uses Gemini Vision when GEMINI_API_KEY is set and validates catalog IDs", async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevFetch = global.fetch;
  process.env.GEMINI_API_KEY = "test-gemini-key";

  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  detectedAttributes: {
                    garment: "shirt",
                    color: "blue",
                    category: "men",
                    style: "formal",
                    pattern: "solid",
                  },
                  reply: "Matched shirt.",
                  recommendedIds: [19, 999999],
                }),
              },
            ],
          },
        },
      ],
    }),
  });

  try {
    const result = await generateVisualSearchResponse({
      imageBuffer: Buffer.from("fake-png-bytes"),
      mimeType: "image/png",
      clientProducts: SAMPLE_CATALOG,
    });

    assert.equal(result.mode, "vision-llm");
    assert.equal(result.reply, "Similar matches from STITCH NOOR:");
    assert.equal(result.recommendations.length, 1);
    assert.equal(result.recommendations[0].id, 19);
  } finally {
    global.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});
