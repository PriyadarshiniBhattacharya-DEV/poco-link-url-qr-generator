import { apiRequest } from "./api-request";
import { ensureGuestId, touchGuestSession } from "../utils/GenerateGuestId";

function buildGuestHeaders(guestToken) {
  const token = guestToken?.trim();
  return token ? { "X-Guest-Token": token } : {};
}

// POST /api/shortener/shorten-url
export async function shortenURL(originalUrl, guestToken = null) {
  const trimmedUrl = originalUrl?.trim();
  if (!trimmedUrl) {
    throw new Error("Original URL is required.");
  }

  const resolvedToken = guestToken ? touchGuestSession() : null;

  return apiRequest("api/shortener/shorten-url", {
    method: "POST",
    headers: buildGuestHeaders(resolvedToken || guestToken),
    body: JSON.stringify({
      originalUrl: trimmedUrl,
    }),
  });
}

// POST /api/shortener/claim-guest-urls
export async function claimGuestURL(guestToken = null) {
  const token = guestToken?.trim();
  if (!token) {
    return { claimedCount: 0, message: "No guest token to claim." };
  }

  return apiRequest("api/shortener/claim-guest-urls", {
    method: "POST",
    headers: {
      "X-Guest-Token": token,
    },
  });
}

/**
 * Fetch the linked short URL for a specific QR code ID.
 * Returns null if no short URL is linked (404).
 * @param {number|string} urlId
 */
export async function getShortUrlById(urlId) {
  if (urlId == null) return null;
  try {
    const res = await apiRequest(`api/shortener/${encodeURIComponent(urlId)}/shorturl`, {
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

// GET /api/shortener/my-urls
export async function getUserURL() {
  return apiRequest("api/shortener/my-urls", {
    method: "GET",
  });
}

export async function getUserRecentURL() {
  return apiRequest("api/shortener/my-recent-urls", {
    method: "GET",
  });
}

// DELETE /api/shortener/delete-url/{shortCode}
export async function deleteURL(shortCode) {
  const code = shortCode?.trim();
  if (!code) {
    throw new Error("Short code is required.");
  }

  return apiRequest(`api/shortener/delete-url/${encodeURIComponent(code)}`, {
    method: "DELETE",
  });
}