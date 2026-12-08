# STITCH NOOR — AI-Powered Fashion E-Commerce Store

A full-stack MERN fashion e-commerce web application featuring an **AI Fashion Shopping Assistant (`NOOR AI Stylist`)**, bundle promo coupons, a UPI QR payment scanner preview, and downloadable order receipts.

**Live Demo:** [https://stitch-noor-ai.onrender.com](https://stitch-noor-ai.onrender.com)  
**GitHub Repository:** [iamhimanipatell/Stitcth_Noor](https://github.com/iamhimanipatell/Stitcth_Noor)

> **Note:** Hosted on Render's free tier — the first request after ~15 minutes of inactivity may take 30–50 seconds while the server wakes up.

---

## Features

- **✦ AI Fashion Shopping Assistant (`NOOR AI Stylist`)**
  - Natural-language outfit suggestions grounded strictly in the store's actual catalog (e.g., *"Suggest an outfit for a date night under ₹2,000"*).
  - Understands budget constraints, categories (`women`, `men`, `kid`), occasions (`date night`, `formal`, `office`, `wedding`, `casual`, `winter`, `summer`, `workout`), colors, garment types, and follow-up refinements.
  - Works out-of-the-box with a built-in NLP recommender (`smart-catalog` mode), and optionally upgrades to **Gemini** or **OpenAI** (`llm` mode) when an API key is provided.
  - Interactive in-chat product cards with **View** and **1-click `+ Cart`**.
- **Storefront & Shopping Cart**
  - Browse Men, Women, and Kids collections, product detail pages with size selection, and live cart management.
- **Bundle Promo Coupons**
  - **`BUY2FOR100`** — Buy any 2 items for $100.
  - **`BUY3FOR280`** — Buy any 3 items for $280.
- **Checkout Page, Payment Scanner & Downloadable Receipt**
  - Proceeding to checkout opens the dedicated `/checkout` page with selectable payment options (defaulting to a static **QR Scanner / UPI** preview), visible clickable coupons, itemized cart totals, and a **Download Receipt** (`.html`) / **Print / Save PDF** option generated from live cart data.
- **Admin Dashboard (`admin/`)**
  - React + Vite panel for adding, listing, and removing store products.

---

## Tech Stack

- **Frontend:** React 19, React Router 7, Context API, CSS
- **Backend:** Node.js, Express 5, Mongoose 8, JWT, Multer, CORS
- **Database:** MongoDB Atlas *(with storefront catalog fallback)*
- **AI Engine:** Built-in catalog intent parser + optional Gemini / OpenAI REST integration
- **Admin Panel:** React 19, Vite 7

---

## Project Structure

```text
FinalEcommerceWebsiteProject/
├── package.json        # Root single-service build & start scripts
├── backend/
│   ├── index.js        # Express server, API routes, & static React serving
│   ├── aiAssistant.js  # Catalog-grounded AI recommendation engine
│   └── aiAssistant.test.js
├── frontend/
│   └── src/
│       ├── Components/AiAssistant/  # Floating & navbar AI Stylist chat UI
│       ├── Components/CartItems/    # Cart, bundle coupons, QR scanner & receipt
│       ├── Context/ShopContext.jsx  # Cart & product catalog state
│       └── config.js                # Same-origin production / localhost dev API URL
└── admin/
    └── src/            # Admin product management UI
```

---

## Run Locally

1. **Install dependencies & start backend** (Terminal 1):
   ```powershell
   cd backend
   npm install
   npm start
   ```
2. **Install dependencies & start frontend** (Terminal 2):
   ```powershell
   cd frontend
   npm install
   npm start
   ```
3. Open [http://localhost:3000](http://localhost:3000).

### Optional Environment Variables (`backend/.env`)

```env
GEMINI_API_KEY=your_gemini_api_key   # Optional: enables generative AI mode
OPENAI_API_KEY=your_openai_api_key   # Optional alternative to Gemini
MONGODB_URI=your_mongodb_atlas_uri   # Optional: custom MongoDB connection string
JWT_SECRET=your_jwt_secret           # Optional: custom JWT signing secret
```

---

## Run Tests

```powershell
# Backend AI assistant unit tests
cd backend
npm test

# Frontend AI Assistant & Cart tests
cd ..\frontend
npx react-scripts test --watchAll=false --testPathPattern="AiAssistant\.test\.js|CartItems\.test\.js"
```
