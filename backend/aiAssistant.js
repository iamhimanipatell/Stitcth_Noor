/**
 * AI Fashion Shopping Assistant engine for STITCH NOOR.
 *
 * Supports:
 * 1. Optional LLM-powered conversational styling (Gemini or OpenAI via env vars)
 *    strictly grounded in the store's actual product database.
 * 2. Built-in zero-dependency NLP intent & styling recommender fallback so the
 *    assistant works immediately out-of-the-box without external API keys.
 */

const OCCASION_SYNONYMS = {
  "date night": [
    "dress",
    "sleek",
    "bodysuit",
    "body suit",
    "jacket",
    "hot vibe",
    "co-ord",
    "coord",
    "black",
    "white",
    "beige",
    "skirt",
    "dreamy",
  ],
  party: [
    "dress",
    "hot vibe",
    "jacket",
    "sleek",
    "bodysuit",
    "body suit",
    "co-ord",
    "black",
    "red",
    "korean",
  ],
  formal: [
    "formal",
    "shirt",
    "coat-suit",
    "coat",
    "suit",
    "solid",
    "beige",
    "slay",
    "blue",
  ],
  office: [
    "formal",
    "shirt",
    "coat-suit",
    "coat",
    "suit",
    "solid",
    "beige",
    "co-ord",
  ],
  wedding: [
    "kurta",
    "kurti",
    "dress",
    "elegant",
    "pearl",
    "coat-suit",
    "dreamy",
    "maxi",
    "white",
  ],
  ethnic: ["kurta", "kurti", "inidan", "indian"],
  casual: [
    "tee",
    "t-shirt",
    "top",
    "oversized",
    "shirt",
    "co-ord",
    "coord",
    "short",
    "street",
    "korean",
    "basic",
  ],
  street: ["street", "bomber", "jacket", "oversized", "korean", "denim"],
  workout: ["gym", "active", "tennis", "combo", "tee"],
  winter: ["jacket", "sweater", "winter", "coat", "bomber"],
  summer: ["tee", "short", "half sleeves", "dress", "strappy", "strapy", "cotton", "skirt"],
};

const CATEGORY_HINTS = {
  women: [
    "women",
    "woman",
    "womens",
    "women's",
    "ladies",
    "female",
    "girl",
    "girls",
    "her",
    "wife",
    "girlfriend",
    "skirt",
    "bodysuit",
    "body suit",
    "dress",
  ],
  men: [
    "men",
    "man",
    "mens",
    "men's",
    "male",
    "guy",
    "guys",
    "him",
    "husband",
    "boyfriend",
    "kurta",
  ],
  kid: [
    "kid",
    "kids",
    "child",
    "children",
    "toddler",
    "boy",
    "little",
    "son",
    "daughter",
  ],
};

const COLOR_WORDS = [
  "black",
  "white",
  "beige",
  "blue",
  "green",
  "red",
  "pink",
  "yellow",
  "purple",
  "coral",
  "pearl",
  "denim",
];

const GARMENT_WORDS = [
  "dress",
  "shirt",
  "tee",
  "jacket",
  "kurta",
  "kurti",
  "skirt",
  "sweater",
  "top",
  "short",
  "co-ord",
  "coord",
  "coat",
  "suit",
  "bodysuit",
  "body suit",
  "combo",
  "pant",
];

const STOP_WORDS = new Set([
  "i",
  "me",
  "my",
  "we",
  "you",
  "a",
  "an",
  "the",
  "for",
  "to",
  "of",
  "in",
  "on",
  "at",
  "with",
  "and",
  "or",
  "is",
  "are",
  "can",
  "please",
  "suggest",
  "recommend",
  "show",
  "find",
  "want",
  "need",
  "looking",
  "look",
  "outfit",
  "outfits",
  "clothes",
  "wear",
  "something",
  "anything",
  "under",
  "below",
  "less",
  "than",
  "max",
  "budget",
  "around",
  "above",
  "over",
  "between",
  "rs",
  "inr",
  "rupees",
  "price",
  "cheap",
  "cheaper",
  "affordable",
  "best",
  "good",
  "nice",
  "style",
  "some",
]);

/**
 * Merges database products and optional client catalog products without duplicates.
 * Database entries take precedence when IDs match.
 */
function mergeProductCatalog(dbProducts = [], clientProducts = []) {
  const byId = new Map();

  for (const item of clientProducts) {
    if (item && item.id != null && item.name) {
      byId.set(Number(item.id), normalizeProduct(item));
    }
  }

  for (const item of dbProducts) {
    if (item && item.id != null && item.name) {
      byId.set(Number(item.id), normalizeProduct(item));
    }
  }

  return Array.from(byId.values()).filter((p) => p.available !== false);
}

function normalizeProduct(product) {
  return {
    id: Number(product.id),
    name: String(product.name).trim(),
    category: String(product.category || "").toLowerCase().trim(),
    new_price: Number(product.new_price) || 0,
    old_price: Number(product.old_price) || 0,
    available: product.available !== false,
    ...(product.image ? { image: product.image } : {}),
  };
}

/**
 * Parses budget, category, occasion, and keyword intent from the current message
 * and recent user turns in conversation history.
 */
function extractIntent(message, history = []) {
  const cleanMsg = String(message || "").trim();
  const lower = cleanMsg.toLowerCase();

  // Combine recent user messages only if current message looks like a short refinement
  const isRefinement =
    cleanMsg.split(/\s+/).length <= 5 &&
    /\b(cheaper|budget|less|under|below|instead|black|white|blue|red|pink|green|men|women|kid|kids|more|other|another)\b/i.test(
      lower
    );

  const priorUserText = isRefinement
    ? history
        .filter((m) => m && m.role === "user" && typeof m.content === "string")
        .slice(-2)
        .map((m) => m.content.toLowerCase())
        .join(" ")
    : "";

  const combinedText = `${priorUserText} ${lower}`.trim();

  // Extract budget constraints
  let maxBudget = null;
  let minBudget = null;

  const betweenMatch = lower.match(
    /(?:between|from)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,]+)\s*(?:and|to|-)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,]+)/i
  );
  if (betweenMatch) {
    minBudget = parseNumber(betweenMatch[1]);
    maxBudget = parseNumber(betweenMatch[2]);
  } else {
    const maxMatch =
      lower.match(
        /(?:under|below|less than|upto|up to|max(?:imum)?|within|budget(?:\s+of)?)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,]+)/i
      ) ||
      lower.match(/(?:₹|rs\.?|inr|\$)\s*([\d,]+)\s*(?:or less|max|budget)/i);

    if (maxMatch) {
      maxBudget = parseNumber(maxMatch[1]);
    } else if (priorUserText) {
      const priorMaxMatch = priorUserText.match(
        /(?:under|below|less than|upto|up to|max(?:imum)?|within)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,]+)/i
      );
      if (priorMaxMatch) {
        maxBudget = parseNumber(priorMaxMatch[1]);
      }
    }

    const minMatch = lower.match(
      /(?:above|over|more than|min(?:imum)?|at least)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,]+)/i
    );
    if (minMatch) {
      minBudget = parseNumber(minMatch[1]);
    }
  }

  // Category detection (current message overrides prior history)
  const category = detectCategory(lower) || (priorUserText ? detectCategory(priorUserText) : null);

  // Occasions, colors, garments, and free keywords
  const occasions = Object.keys(OCCASION_SYNONYMS).filter((occ) =>
    combinedText.includes(occ) ||
    (occ === "workout" && /\b(gym|fitness|sport|active|running)\b/.test(combinedText)) ||
    (occ === "date night" && /\b(date|dinner|romantic|evening)\b/.test(combinedText)) ||
    (occ === "formal" && /\b(interview|business|meeting|blazer)\b/.test(combinedText)) ||
    (occ === "ethnic" && /\b(festival|diwali|puja|traditional|indian)\b/.test(combinedText)) ||
    (occ === "winter" && /\b(cold|warm|cozy|chilly)\b/.test(combinedText)) ||
    (occ === "summer" && /\b(hot|sunny|beach|lightweight)\b/.test(combinedText))
  );

  const colors = COLOR_WORDS.filter((c) => new RegExp(`\\b${c}\\b`, "i").test(combinedText));
  const garments = GARMENT_WORDS.filter((g) => combinedText.includes(g));

  const tokens = combinedText
    .replace(/[₹$,.!?'"()]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));

  const sortPreference = /\b(cheap|cheaper|cheapest|affordable|lowest|budget)\b/.test(lower)
    ? "price_asc"
    : /\b(expensive|premium|luxury|highest)\b/.test(lower)
      ? "price_desc"
      : /\b(discount|deal|offer|sale)\b/.test(lower)
        ? "discount_desc"
        : "relevance";

  return {
    raw: cleanMsg,
    maxBudget,
    minBudget,
    category,
    occasions,
    colors,
    garments,
    tokens: Array.from(new Set(tokens)),
    sortPreference,
  };
}

function parseNumber(str) {
  const num = Number(String(str).replace(/,/g, ""));
  return Number.isFinite(num) ? num : null;
}

function detectCategory(text) {
  // Check "women" before "men" because "women" contains "men" as a substring
  const checkOrder = ["women", "kid", "men"];
  for (const cat of checkOrder) {
    for (const hint of CATEGORY_HINTS[cat]) {
      const escaped = hint.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(text)) {
        return cat;
      }
    }
  }
  return null;
}

/**
 * Scores and ranks catalog items against parsed shopping intent.
 */
function recommendFromCatalog(products, intent, limit = 4) {
  let pool = products.slice();

  // Hard filter by category if specified
  let categoryMatched = true;
  if (intent.category) {
    const catPool = pool.filter((p) => p.category === intent.category);
    if (catPool.length > 0) {
      pool = catPool;
    } else {
      categoryMatched = false;
    }
  }

  // Hard filter by budget if specified
  let budgetMatched = true;
  if (intent.maxBudget !== null) {
    const underBudget = pool.filter((p) => p.new_price <= intent.maxBudget);
    if (underBudget.length > 0) {
      pool = underBudget;
    } else {
      budgetMatched = false;
    }
  }

  if (intent.minBudget !== null) {
    const overMin = pool.filter((p) => p.new_price >= intent.minBudget);
    if (overMin.length > 0) {
      pool = overMin;
    }
  }

  // Score remaining pool
  const scored = pool.map((product) => {
    const nameLower = product.name.toLowerCase();
    let score = 0;

    for (const occ of intent.occasions) {
      const synonyms = OCCASION_SYNONYMS[occ] || [];
      for (const term of synonyms) {
        if (nameLower.includes(term)) {
          score += 6;
        }
      }
    }

    for (const color of intent.colors) {
      if (nameLower.includes(color)) {
        score += 10;
      }
    }

    for (const garment of intent.garments) {
      if (nameLower.includes(garment)) {
        score += 10;
      }
    }

    for (const token of intent.tokens) {
      if (nameLower.includes(token)) {
        score += 4;
      }
    }

    // Small boost for higher discount when items tie
    const discountPct =
      product.old_price > product.new_price
        ? (product.old_price - product.new_price) / product.old_price
        : 0;
    score += discountPct * 2;

    return { product, score };
  });

  scored.sort((a, b) => {
    if (intent.sortPreference === "price_asc") {
      return a.product.new_price - b.product.new_price || b.score - a.score;
    }
    if (intent.sortPreference === "price_desc") {
      return b.product.new_price - a.product.new_price || b.score - a.score;
    }
    if (intent.sortPreference === "discount_desc") {
      const discA = a.product.old_price - a.product.new_price;
      const discB = b.product.old_price - b.product.new_price;
      return discB - discA || b.score - a.score;
    }
    if (!budgetMatched && intent.maxBudget !== null) {
      // Show closest affordable alternatives first
      return a.product.new_price - b.product.new_price || b.score - a.score;
    }
    return b.score - a.score || a.product.new_price - b.product.new_price;
  });

  const hasKeywordIntent =
    intent.occasions.length > 0 ||
    intent.colors.length > 0 ||
    intent.garments.length > 0 ||
    intent.tokens.length > 0;

  const positiveMatches = scored.filter((s) => s.score >= 4);
  const selected = (hasKeywordIntent && positiveMatches.length > 0 ? positiveMatches : scored)
    .slice(0, limit)
    .map((s) => s.product);

  return {
    recommendations: selected,
    budgetMatched,
    categoryMatched,
    exactStyleMatch: !hasKeywordIntent || positiveMatches.length > 0,
  };
}

function buildRuleBasedReply(intent, result) {
  const { recommendations, budgetMatched, categoryMatched, exactStyleMatch } = result;

  if (recommendations.length === 0) {
    return "I couldn't find any available products in the catalog right now. Please check back once products are loaded!";
  }

  const parts = [];

  if (!budgetMatched && intent.maxBudget !== null) {
    parts.push(
      `We don't currently have items priced under ₹${intent.maxBudget.toLocaleString("en-IN")}, so here are the closest affordable picks from our store:`
    );
  } else if (!categoryMatched && intent.category) {
    parts.push(
      `I couldn't find items in the "${intent.category}" section matching that request, so here are our closest styles across the store:`
    );
  } else if (!exactStyleMatch) {
    const scope = intent.category ? ` in ${intent.category}'s wear` : "";
    const budgetText =
      intent.maxBudget !== null ? ` under ₹${intent.maxBudget.toLocaleString("en-IN")}` : "";
    parts.push(
      `I didn't find an exact keyword match${scope}${budgetText}, but here are versatile pieces from STITCH NOOR that fit best:`
    );
  } else {
    const descriptors = [];
    if (intent.occasions.length > 0) {
      descriptors.push(intent.occasions[0]);
    } else if (intent.garments.length > 0) {
      descriptors.push(intent.garments[0]);
    }
    if (intent.category) {
      descriptors.push(`${intent.category}'s`);
    }
    const label = descriptors.length > 0 ? descriptors.join(" ") : "styled";
    const budgetText =
      intent.maxBudget !== null ? ` under ₹${intent.maxBudget.toLocaleString("en-IN")}` : "";

    parts.push(`Here are top ${label} picks from STITCH NOOR${budgetText}:`);
  }

  const bullets = recommendations.map(
    (p) => `• ${p.name} (${p.category}) — ₹${p.new_price} (was ₹${p.old_price})`
  );
  parts.push(bullets.join("\n"));
  parts.push("Click any card below to view details or add it straight to your cart.");

  return parts.join("\n\n");
}

/**
 * Calls Gemini or OpenAI if an API key is configured in environment variables,
 * returning { reply, recommendedIds } strictly validated against the catalog.
 */
async function tryLLMRecommendation({ message, history, products }) {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (!geminiKey && !openaiKey) {
    return null;
  }

  const catalogSummary = products.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price: p.new_price,
    old_price: p.old_price,
  }));

  const systemPrompt = [
    "You are the AI Fashion Shopping Assistant for STITCH NOOR, an online clothing store.",
    "Recommend ONLY products that exist in the provided catalog JSON. Never invent product names, IDs, or prices.",
    "Prices in the catalog are in INR (₹). Respect user budget, category (women/men/kid), occasion, and style preferences.",
    "Return ONLY valid JSON with exact keys:",
    '{"reply": "short friendly styling advice (2-4 sentences)", "recommendedIds": [1, 2, 3]}',
    "Choose 1 to 4 matching product IDs. If nothing matches the exact budget, be honest and suggest the closest options.",
    `Catalog: ${JSON.stringify(catalogSummary)}`,
  ].join("\n");

  const recentHistory = history
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && m.content)
    .slice(-6);

  if (geminiKey) {
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const contents = [
      ...recentHistory.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: String(m.content) }],
      })),
      { role: "user", parts: [{ text: String(message) }] },
    ];

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: {
            temperature: 0.4,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!res.ok) {
      throw new Error(`Gemini API responded with ${res.status}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return parseAndValidateLLMJson(rawText, products);
  }

  if (openaiKey) {
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const messages = [
      { role: "system", content: systemPrompt },
      ...recentHistory.map((m) => ({
        role: m.role,
        content: String(m.content),
      })),
      { role: "user", content: String(message) },
    ];

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages,
      }),
    });

    if (!res.ok) {
      throw new Error(`OpenAI API responded with ${res.status}`);
    }

    const data = await res.json();
    const rawText = data?.choices?.[0]?.message?.content;
    return parseAndValidateLLMJson(rawText, products);
  }

  return null;
}

function parseAndValidateLLMJson(rawText, products) {
  if (!rawText) return null;
  const cleaned = String(rawText)
    .replace(/^```json\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed.reply !== "string" || !Array.isArray(parsed.recommendedIds)) {
    return null;
  }

  const productMap = new Map(products.map((p) => [p.id, p]));
  const validProducts = parsed.recommendedIds
    .map((id) => productMap.get(Number(id)))
    .filter(Boolean)
    .slice(0, 4);

  if (validProducts.length === 0) {
    return null;
  }

  return {
    reply: parsed.reply.trim(),
    recommendations: validProducts,
  };
}

/**
 * Main entry point for answering a shopping assistant query.
 */
async function generateFashionResponse({
  message,
  history = [],
  dbProducts = [],
  clientProducts = [],
}) {
  const catalog = mergeProductCatalog(dbProducts, clientProducts);

  if (!message || !String(message).trim()) {
    return {
      reply:
        "Tell me what you're shopping for — like occasion, style, category (women/men/kids), or budget!",
      recommendations: catalog.slice(0, 4),
      mode: "prompt",
    };
  }

  // Handle simple greetings naturally
  if (/^(hi|hello|hey|hii|hola|namaste)[\s!.]*$/i.test(String(message).trim())) {
    return {
      reply:
        "Hi! Welcome to STITCH NOOR. Ask me for outfit ideas by occasion, style, category, or budget — for example: \"Suggest an outfit for a date night under ₹2,000.\"",
      recommendations: [],
      mode: "greeting",
    };
  }

  // Try LLM first if API key is configured, falling back seamlessly on error
  try {
    const llmResult = await tryLLMRecommendation({
      message,
      history,
      products: catalog,
    });
    if (llmResult) {
      return {
        reply: llmResult.reply,
        recommendations: llmResult.recommendations,
        mode: "llm",
      };
    }
  } catch (err) {
    console.warn("AI Assistant LLM fallback triggered:", err.message);
  }

  const intent = extractIntent(message, history);
  const result = recommendFromCatalog(catalog, intent, 4);
  const reply = buildRuleBasedReply(intent, result);

  return {
    reply,
    recommendations: result.recommendations,
    mode: "smart-catalog",
    filters: {
      category: intent.category,
      maxBudget: intent.maxBudget,
      occasions: intent.occasions,
    },
  };
}

module.exports = {
  mergeProductCatalog,
  extractIntent,
  recommendFromCatalog,
  generateFashionResponse,
};
