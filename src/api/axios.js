import axios from "axios";

const MISSING_API_URL_ERROR =
  "[config] VITE_API_URL is required in non-local/production environments. Refusing to fall back to a raw IP.";

export function resolveApiBaseUrl(overrides = {}) {
  const envUrl =
    overrides.envUrl !== undefined ? overrides.envUrl : import.meta.env.VITE_API_URL;
  const isProd =
    overrides.isProd !== undefined ? overrides.isProd : Boolean(import.meta.env.PROD);
  const hasWindow =
    overrides.hasWindow !== undefined
      ? overrides.hasWindow
      : typeof window !== "undefined" && Boolean(window.location);

  if (hasWindow) {
    const hostname =
      overrides.hostname !== undefined ? overrides.hostname : window.location.hostname;
    const isLocal =
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "0.0.0.0" ||
      hostname.endsWith(".local");

    if (isLocal) {
      if (envUrl && (envUrl.includes("localhost") || envUrl.includes("127.0.0.1"))) {
        return envUrl;
      }
      return "http://localhost:4100";
    }

    if (envUrl && !envUrl.includes("localhost") && !envUrl.includes("127.0.0.1")) {
      return envUrl;
    }
    console.error(MISSING_API_URL_ERROR);
    throw new Error(MISSING_API_URL_ERROR);
  }

  if (envUrl) {
    return envUrl;
  }
  if (isProd) {
    console.error(MISSING_API_URL_ERROR);
    throw new Error(MISSING_API_URL_ERROR);
  }
  return "http://localhost:4100";
}

const rawApiUrl = resolveApiBaseUrl();
const cleanApiUrl = rawApiUrl
  .replace(/\/+$/, "")
  .replace(/\/api(?:\/admin)?$/, "");
const baseURL = `${cleanApiUrl}/api/admin`;

export const api = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("admin_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("admin_token");
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(err);
  }
);
