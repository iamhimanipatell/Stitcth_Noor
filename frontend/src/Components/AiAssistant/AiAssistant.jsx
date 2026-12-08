import React, { useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShopContext } from "../../Context/ShopContext";
import "./AiAssistant.css";

const API_BASE_URL = "http://localhost:4000";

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
    "Hi! I'm your STITCH NOOR AI Stylist. Tell me the occasion, style, category (women, men, kids), or budget and I'll pick outfits straight from our store.",
  recommendations: [],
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

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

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

  const resolveRecommendations = (recs = []) => {
    const catalogById = new Map(all_product.map((p) => [Number(p.id), p]));
    return recs
      .map((rec) => catalogById.get(Number(rec.id)) || rec)
      .filter((p) => p && p.id != null);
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
      const compactCatalog = all_product.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        new_price: p.new_price,
        old_price: p.old_price,
        available: p.available !== false,
      }));

      const response = await fetch(`${API_BASE_URL}/api/ai-assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(0, -1),
          clientProducts: compactCatalog,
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
        recommendations: resolveRecommendations(data.recommendations),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const fallback = localFallbackRecommend(trimmed, all_product);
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
                <p className="ai-subtitle">Real-time picks from our catalog</p>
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
                <div className="ai-bubble">{msg.content}</div>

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
                            <span className="ai-rec-new">₹{product.new_price}</span>
                            {product.old_price > product.new_price && (
                              <span className="ai-rec-old">₹{product.old_price}</span>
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
                <p className="ai-starter-label">Try asking:</p>
                <div className="ai-starter-chips">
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

          <form className="ai-input-bar" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for date night, formal, under ₹2,000..."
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
