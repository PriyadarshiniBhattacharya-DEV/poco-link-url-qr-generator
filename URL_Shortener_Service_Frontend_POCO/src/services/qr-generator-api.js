import { apiRequest } from "./api-request";
import { BASE_URL } from "../../config";

function guestHeaders(guestToken) {
  return guestToken ? { "X-Guest-Token": guestToken } : {};
}

function buildBaseUrl() {
  return BASE_URL ? BASE_URL.replace(/\/+$/, "") : "";
}

function encodeId(value, label = "ID") {
  if (value === null || value === undefined || String(value).trim() === "") {
    throw new Error(`${label} is required.`);
  }
  return encodeURIComponent(String(value).trim());
}

/**
 * Generate a standalone QR code for a URL (guest or authenticated user).
 * @param {{ url: string, guestIdentifier?: string }} payload
 * @param {string} [guestToken]
 */
export async function generateQrCode(payload, guestToken) {
  return apiRequest("api/qr/generate", {
    method: "POST",
    headers: guestHeaders(guestToken),
    body: JSON.stringify(payload),
  });
}

/**
 * Generate or retrieve the QR code linked to a shortened URL entity.
 * @param {number | string} shortUrlId
 */
export async function generateOrGetShortUrlQr(shortUrlId) {
  return apiRequest(`api/qr/short-url/${encodeId(shortUrlId, "Short URL ID")}`, {
    method: "POST",
  });
}

/**
 * Claim guest QR codes into the authenticated user's account.
 * @param {string} guestToken
 */
export async function claimGuestQrCodes(guestToken) {
  return apiRequest("api/qr/claim-guest-qrs", {
    method: "POST",
    headers: guestHeaders(guestToken),
  });
}

/**
 * Fetch all QR codes belonging to the logged-in user.
 */
export async function getMyQrCodes() {
  return apiRequest("api/qr/my-qrs", {
    method: "GET",
  });
}

/**
 * Fetch the linked short URL for a specific QR code ID.
 * Returns null if no short URL is linked (404).
 * @param {number | string} qrId
 */
export async function getQrShortUrl(qrId) {
  if (qrId === null || qrId === undefined || String(qrId).trim() === "") {
    return null;
  }
  try {
    const res = await apiRequest(`api/qr/${encodeId(qrId, "QR ID")}/shorturl`, {
      method: "GET",
    });
    return res?.shortUrl || null;
  } catch (err) {
    if (err?.status === 404) {
      return null;
    }
    throw err;
  }
}

/**
 * Fetch the top 5 most recent QR codes for the logged-in user.
 */
export async function getMyRecentQrCodes() {
  return apiRequest("api/qr/my-recent-qrs", {
    method: "GET",
  });
}

/**
 * Fetch QR codes associated with a guest session token.
 * @param {string} guestToken
 */
export async function getGuestQrCodes(guestToken) {
  return apiRequest("api/qr/guest-qrs", {
    method: "GET",
    headers: guestHeaders(guestToken),
  });
}

/**
 * Delete a QR code owned by the logged-in user.
 * @param {number | string} qrId
 */
export async function deleteQrCode(qrId) {
  return apiRequest(`api/qr/delete-qr/${encodeId(qrId, "QR ID")}`, {
    method: "DELETE",
  });
}

/**
 * Direct PNG image URL by QR ID (supports optional download=true).
 * @param {number | string} qrId
 * @param {{ download?: boolean }} [options]
 */
export function getQrImageUrl(qrId, { download = false } = {}) {
  const query = download ? "?download=true" : "";
  return `${buildBaseUrl()}/api/qr/${encodeId(qrId, "QR ID")}/image${query}`;
}

/**
 * Direct PNG image URL by Shortened URL ID (supports optional download=true).
 * @param {number | string} shortUrlId
 * @param {{ download?: boolean }} [options]
 */
export function getShortUrlQrImageUrl(shortUrlId, { download = false } = {}) {
  const query = download ? "?download=true" : "";
  return `${buildBaseUrl()}/api/qr/short-url/${encodeId(shortUrlId, "Short URL ID")}/image${query}`;
}

export async function getQrAnalytics(qrId) {
  return apiRequest(`api/analytics/qr/${encodeId(qrId, "QR ID")}`, {
    method: "GET",
  });
}

export function getQrScanUrl(qrId) {
  return `${buildBaseUrl()}/api/qr/${encodeId(qrId, "QR ID")}/scan`;
}

export function getShortUrlQrScanUrl(shortUrlId) {
  return `${buildBaseUrl()}/api/qr/short-url/${encodeId(shortUrlId, "Short URL ID")}/scan`;
}

export function redirectToQrScan(qrId) {
  window.location.assign(getQrScanUrl(qrId));
}

export function openQrScanInNewTab(qrId) {
  window.open(getQrScanUrl(qrId), "_blank", "noopener,noreferrer");
}

export function redirectToShortUrlQrScan(shortUrlId) {
  window.location.assign(getShortUrlQrScanUrl(shortUrlId));
}

export function openShortUrlQrScanInNewTab(shortUrlId) {
  window.open(getShortUrlQrScanUrl(shortUrlId), "_blank", "noopener,noreferrer");
}