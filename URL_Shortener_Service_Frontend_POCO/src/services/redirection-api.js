import { BASE_URL } from "../../config";

function buildRedirectUrl(shortCode) {
  const cleanBase = BASE_URL.replace(/\/+$/, "");
  const cleanCode = encodeURIComponent(String(shortCode || "").trim());
  return `${cleanBase}/${cleanCode}`;
}

// Navigate the current browser tab to the short link (triggers 302 -> originalUrl)
export function redirectToShortUrl(shortCode) {
  window.location.assign(buildRedirectUrl(shortCode));
}

// Or open in a new tab
export function openShortUrlInNewTab(shortCode) {
  window.open(buildRedirectUrl(shortCode), "_blank", "noopener,noreferrer");
}