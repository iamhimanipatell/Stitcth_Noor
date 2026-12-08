const rawUrl =
  process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === "production" ? "" : "http://localhost:4000");

export const API_BASE_URL = rawUrl.replace(/\/+$/, "");
