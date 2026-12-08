import React, { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShopContext } from "../../Context/ShopContext";
import { API_BASE_URL } from "../../config";
import { analyzeImagePixels } from "./visualAnalyzer";
import "./AiAssistant.css";

const STARTER_PROMPTS = [
  "Suggest an outfit for a date night under ₹2,000",
  "Formal office look for women",
  "Casual street style for men",
  "Winter wear for kids",
];

const INITIAL_MESSAGE = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi! I'm your STITCH NOOR AI Stylist. Ask for outfit ideas by occasion or budget — or tap 📷 below to upload an outfit photo and shop similar looks!",
  recommendations: [],
  detectedAttributes: null,
};

/**
 * Lightweight local fallback used only if the backend API is unreachable.
 */
function localFallbackRecommend(query, products) {
  const lower = query.toLowerCase();
  const budgetMatch = lower.match(/(?:under|below|less than|max)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,]+)/i);
  const maxBudget = budgetMatch ? Number(budgetMatch[1].replace(/,/g, "")) : null;

  const category = /\bwomen\b|\bwoman\b|\bdress\b|\bskirt\b/i.test(lower)
    ? "women"
    : /\bkids?\b|\bchild/i.test(lower)
      ? "kid"
      : /\bmen\b|\bman\b|\bkurta\b/i.test(lower)
        ? "men"
        : null;

  let pool = products.filter((p) => p && p.available !== false);
  if (category) {
    const filtered = pool.filter((p) => p.category === category);
    if (filtered.length > 0) pool = filtered;
  }
  if (maxBudget !== null && Number.isFinite(maxBudget)) {
    const under = pool.filter((p) => Number(p.new_price) <= maxBudget);
    if (under.length > 0) pool = under;
  }

  const keywords = lower
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  const scored = pool
    .map((p) => {
      const nameLower = String(p.name || "").toLowerCase();
      let score = 0;
      for (const kw of keywords) {
        if (nameLower.includes(kw)) score += 3;
      }
      if (lower.includes("date") && /(dress|bodysuit|jacket|co-ord|sleek|black)/i.test(nameLower)) {
        score += 5;
      }
      if (lower.includes("formal") && /(formal|coat|suit|solid|shirt)/i.test(nameLower)) {
        score += 5;
      }
      if (lower.includes("winter") && /(jacket|sweater|winter|coat)/i.test(nameLower)) {
        score += 5;
      }
      if (lower.includes("casual") || lower.includes("street")) {
        if (/(tee|shirt|street|bomber|co-ord|korean)/i.test(nameLower)) score += 4;
      }
      return { product: p, score };
    })
    .sort((a, b) => b.score - a.score || a.product.new_price - b.product.new_price)
    .slice(0, 4)
    .map((x) => x.product);

  return {
    reply:
      scored.length > 0
        ? "Here are curated picks from STITCH NOOR that match your request:"
        : "I couldn't find matching products right now.",
    recommendations: scored,
  };
}

const AiAssistant = () => {
  const { all_product, addToCart } = useContext(ShopContext);
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);
  const [addedIds, setAddedIds] = useState({});
  const [selectedCategory, setSelectedCategory] = useState("");

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const lastVisualRef = useRef(null);

  useEffect(() => {
    const handleOpenEvent = () => setIsOpen(true);
    window.addEventListener("open-noor-ai", handleOpenEvent);
    return () => window.removeEventListener("open-noor-ai", handleOpenEvent);
  }, []);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView?.({ behavior: "smooth" });
      inputRef.current?.focus?.();
    }
  }, [messages, isOpen]);

  const buildCompactCatalog = () =>
    all_product.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      new_price: p.new_price,
      old_price: p.old_price,
      available: p.available !== false,
    }));

  const resolveRecommendations = (recs = [], categoryOverride = selectedCategory, fallbackQuery = "") => {
    const catalogById = new Map(all_product.map((p) => [Number(p.id), p]));
    let resolved = recs
      .map((rec) => catalogById.get(Number(rec.id)) || rec)
      .filter((p) => p && p.id != null);

    if (categoryOverride) {
      const catFiltered = resolved.filter((p) => p.category === categoryOverride);
      if (catFiltered.length > 0) {
        return catFiltered;
      }
      const localMatches = localFallbackRecommend(
        `${fallbackQuery} ${categoryOverride}`.trim(),
        all_product
      ).recommendations;
      return localMatches.filter((p) => p.category === categoryOverride);
    }

    // In Auto mode, lock to the top match's category so men/women/kids never mix
    const primaryCat = resolved[0]?.category;
    return primaryCat ? resolved.filter((p) => p.category === primaryCat) : resolved;
  };

  const sendMessage = async (textOverride) => {
    const trimmed = String(textOverride ?? input).trim();
    if (!trimmed || isLoading) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
      recommendations: [],
    };

    const nextHistory = [...messages, userMsg]
      .filter((m) => m.id !== "welcome")
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    if (textOverride === undefined) {
      setInput("");
    }
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/ai-assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(0, -1),
          selectedCategory: selectedCategory || null,
          clientProducts: buildCompactCatalog(),
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Assistant request failed");
      }

      const assistantMsg = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: data.reply,
        recommendations: resolveRecommendations(data.recommendations, selectedCategory, trimmed),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const fallbackQuery = selectedCategory ? `${trimmed} ${selectedCategory}` : trimmed;
      const fallback = localFallbackRecommend(fallbackQuery, all_product);
      const assistantMsg = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: fallback.reply,
        recommendations: fallback.recommendations,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || isLoading) return;

    const note = input.trim();
    setInput("");

    const previewUrl =
      typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : "";

    const userMsg = {
      id: `user-img-${Date.now()}`,
      role: "user",
      content: note || "",
      imagePreviewUrl: previewUrl,
      recommendations: [],
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    let analyzed = { uploadFile: file, visualFeatures: null };
    try {
      analyzed = await analyzeImagePixels(file);
      lastVisualRef.current = {
        uploadFile: analyzed.uploadFile,
        visualFeatures: analyzed.visualFeatures,
        note,
      };

      const formData = new FormData();
      formData.append("image", analyzed.uploadFile, "look.jpg");
      if (note) formData.append("note", note);
      if (selectedCategory) formData.append("selectedCategory", selectedCategory);
      if (analyzed.visualFeatures) {
        formData.append("visualFeatures", JSON.stringify(analyzed.visualFeatures));
      }
      formData.append("clientProducts", JSON.stringify(buildCompactCatalog()));

      const response = await fetch(`${API_BASE_URL}/api/ai-assistant/visual-search`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Visual search failed");
      }

      const colorQuery = Array.isArray(analyzed.visualFeatures?.colors)
        ? analyzed.visualFeatures.colors.join(" ")
        : "";

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-img-${Date.now()}`,
          role: "assistant",
          content: "Similar matches from STITCH NOOR:",
          recommendations: resolveRecommendations(
            data.recommendations,
            selectedCategory,
            `${colorQuery} ${note}`.trim()
          ),
        },
      ]);
    } catch (err) {
      const colorQuery = Array.isArray(analyzed.visualFeatures?.colors)
        ? analyzed.visualFeatures.colors.join(" ")
        : "";
      const fallback = localFallbackRecommend(
        `${colorQuery} ${selectedCategory} ${note}`.trim(),
        all_product
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-img-${Date.now()}`,
          role: "assistant",
          content: "Similar matches from STITCH NOOR:",
          recommendations: resolveRecommendations(
            fallback.recommendations,
            selectedCategory,
            `${colorQuery} ${note}`.trim()
          ),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCategorySelect = async (newCategory) => {
    setSelectedCategory(newCategory);
    const lastVisual = lastVisualRef.current;
    if (!lastVisual || isLoading) return;

    const colorQuery = Array.isArray(lastVisual.visualFeatures?.colors)
      ? lastVisual.visualFeatures.colors.join(" ")
      : "";
    const fallbackQuery = `${colorQuery} ${lastVisual.note || ""}`.trim();

    setIsLoading(true);
    try {
      const formData = new FormData();
      formData.append("image", lastVisual.uploadFile, "look.jpg");
      if (lastVisual.note) formData.append("note", lastVisual.note);
      if (newCategory) formData.append("selectedCategory", newCategory);
      if (lastVisual.visualFeatures) {
        formData.append("visualFeatures", JSON.stringify(lastVisual.visualFeatures));
      }
      formData.append("clientProducts", JSON.stringify(buildCompactCatalog()));

      const response = await fetch(`${API_BASE_URL}/api/ai-assistant/visual-search`, {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Visual refresh failed");
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-cat-${Date.now()}`,
          role: "assistant",
          content: "Similar matches from STITCH NOOR:",
          recommendations: resolveRecommendations(data.recommendations, newCategory, fallbackQuery),
        },
      ]);
    } catch (_) {
      const fallback = localFallbackRecommend(
        `${fallbackQuery} ${newCategory}`.trim(),
        all_product
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-cat-${Date.now()}`,
          role: "assistant",
          content: "Similar matches from STITCH NOOR:",
          recommendations: resolveRecommendations(
            fallback.recommendations,
            newCategory,
            fallbackQuery
          ),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage();
  };

  const handleAddToCart = (productId) => {
    addToCart(productId);
    setAddedIds((prev) => ({ ...prev, [productId]: true }));
    setTimeout(() => {
      setAddedIds((prev) => ({ ...prev, [productId]: false }));
    }, 1800);
  };

  const handleViewProduct = (productId) => {
    navigate(`/product/${productId}`);
    window.scrollTo?.(0, 0);
  };

  const handleReset = () => {
    lastVisualRef.current = null;
    setMessages([INITIAL_MESSAGE]);
  };

  return (
    <div className="ai-assistant-root">
      {!isOpen && (
        <button
          type="button"
          className="ai-fab"
          onClick={() => setIsOpen(true)}
          aria-label="Open AI Fashion Shopping Assistant"
        >
          <span className="ai-fab-sparkle" aria-hidden="true">✦</span>
          <span className="ai-fab-text">AI Stylist</span>
        </button>
      )}

      {isOpen && (
        <section
          className="ai-drawer"
          role="dialog"
          aria-label="STITCH NOOR AI Fashion Shopping Assistant"
        >
          <header className="ai-header">
            <div className="ai-header-info">
              <div className="ai-avatar" aria-hidden="true">✦</div>
              <div>
                <h2 className="ai-title">NOOR AI Stylist</h2>
                <p className="ai-subtitle">Text + 📷 Visual Shop the Look</p>
              </div>
            </div>
            <div className="ai-header-actions">
              <button
                type="button"
                className="ai-icon-btn"
                onClick={handleReset}
                title="Start new conversation"
                aria-label="Reset conversation"
              >
                ↺
              </button>
              <button
                type="button"
                className="ai-icon-btn"
                onClick={() => setIsOpen(false)}
                title="Close assistant"
                aria-label="Close AI assistant"
              >
                ✕
              </button>
            </div>
          </header>

          <div className="ai-messages">
            {messages.map((msg) => (
              <div key={msg.id} className={`ai-message ai-message-${msg.role}`}>
                {msg.imagePreviewUrl && (
                  <img
                    src={msg.imagePreviewUrl}
                    alt="Uploaded outfit inspiration"
                    className="ai-uploaded-preview"
                  />
                )}
                {msg.content && <div className="ai-bubble">{msg.content}</div>}

                {msg.detectedAttributes && (
                  <div className="ai-attr-list" aria-label="Detected look attributes">
                    {Object.entries(msg.detectedAttributes).map(([key, val]) => (
                      <span key={key} className="ai-attr-badge">
                        {key}: <strong>{val}</strong>
                      </span>
                    ))}
                  </div>
                )}

                {msg.recommendations && msg.recommendations.length > 0 && (
                  <div className="ai-rec-grid">
                    {msg.recommendations.map((product) => (
                      <div key={product.id} className="ai-rec-card">
                        <img
                          src={product.image}
                          alt={product.name}
                          className="ai-rec-img"
                          onClick={() => handleViewProduct(product.id)}
                        />
                        <div className="ai-rec-body">
                          <span className="ai-rec-cat">{product.category}</span>
                          <p
                            className="ai-rec-name"
                            onClick={() => handleViewProduct(product.id)}
                          >
                            {product.name}
                          </p>
                          <div className="ai-rec-prices">
                            <span className="ai-rec-new">${product.new_price}</span>
                            {product.old_price > product.new_price && (
                              <span className="ai-rec-old">${product.old_price}</span>
                            )}
                          </div>
                          <div className="ai-rec-actions">
                            <button
                              type="button"
                              className="ai-btn-view"
                              onClick={() => handleViewProduct(product.id)}
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className={`ai-btn-cart ${addedIds[product.id] ? "is-added" : ""}`}
                              onClick={() => handleAddToCart(product.id)}
                            >
                              {addedIds[product.id] ? "Added ✓" : "+ Cart"}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {messages.length === 1 && !isLoading && (
              <div className="ai-starter-list">
                <p className="ai-starter-label">Try asking or upload an outfit photo:</p>
                <div className="ai-starter-chips">
                  <button
                    type="button"
                    className="ai-chip ai-chip-photo"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    📷 Upload Outfit Photo
                  </button>
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="ai-chip"
                      onClick={() => sendMessage(prompt)}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isLoading && (
              <div className="ai-message ai-message-assistant">
                <div className="ai-bubble ai-typing" aria-label="AI Stylist is thinking">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="ai-category-bar" role="group" aria-label="Filter recommendations by category">
            <span className="ai-category-label">For:</span>
            {[
              { id: "", label: "Auto" },
              { id: "women", label: "Women" },
              { id: "men", label: "Men" },
              { id: "kid", label: "Kids" },
            ].map((cat) => (
              <button
                key={cat.label}
                type="button"
                className={`ai-cat-pill ${selectedCategory === cat.id ? "is-active" : ""}`}
                onClick={() => handleCategorySelect(cat.id)}
                disabled={isLoading}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <form className="ai-input-bar" onSubmit={handleSubmit}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="ai-file-input"
              aria-label="Upload outfit photo input"
            />
            <button
              type="button"
              className="ai-upload-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
              title="Upload photo to Shop the Look"
              aria-label="Upload Photo"
            >
              📷
            </button>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask or add a note & tap 📷..."
              disabled={isLoading}
              aria-label="Ask AI Fashion Shopping Assistant"
            />
            <button type="submit" disabled={isLoading || !input.trim()}>
              Send
            </button>
          </form>
        </section>
      )}
    </div>
  );
};

export default AiAssistant;
