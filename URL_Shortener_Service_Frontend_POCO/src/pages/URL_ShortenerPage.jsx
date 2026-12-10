import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  shortenURL,
  getUserRecentURL,
  getShortUrlById,
  getQrImageUrl,
} from "../services/api";
import { useAuth } from "../context/AuthContext";

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function getOrCreateGuestToken() {
  const existing = localStorage.getItem("poco_guest_id");
  if (existing) return existing;
  const created =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `guest_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  localStorage.setItem("poco_guest_id", created);
  return created;
}

function formatCreatedDate(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function normalizeRecentLinks(response) {
  const rawList = Array.isArray(response)
    ? response
    : response?.urls || response?.recentUrls || [];

  return rawList.map((item, idx) => {
    const payload = item?.data && typeof item.data === "object" ? item.data : item;
    const qrCodeId =
      payload?.qrCodeId ??
      payload?.qr_code_id ??
      payload?.qrCode?.id ??
      item?.qrCodeId ??
      null;

    return {
      id: payload?.id ?? null,
      keyId: payload?.id ?? payload?.shortCode ?? `recent_${idx}`,
      originalUrl: payload?.originalUrl || payload?.original_url || "",
      shortUrl: payload?.shortUrl || payload?.short_url || "",
      qrCodeId,
      createdAtRaw: payload?.createdAt || payload?.created_at || null,
      expiresAt: payload?.expiresAt || payload?.expires_at || null,
      createdAt:
        payload?.createdAt || payload?.created_at
          ? new Date(payload.createdAt || payload.created_at).toLocaleTimeString(
              [],
              {
                hour: "2-digit",
                minute: "2-digit",
              }
            )
          : "",
    };
  });
}

export default function URL_ShortenerPage() {
  const { isLoggedIn } = useAuth();
  const [searchParams] = useSearchParams();

  const [originalUrl, setOriginalUrl] = useState(
    () => searchParams.get("url") || ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [shortenedUrl, setShortenedUrl] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [recentLinks, setRecentLinks] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(false);
  const [previewQr, setPreviewQr] = useState(null);

  useEffect(() => {
    const incomingUrl = searchParams.get("url");
    if (incomingUrl) {
      setOriginalUrl(incomingUrl);
      setShortenedUrl("");
      setError("");
    }
  }, [searchParams]);

  // Load recent links only for logged-in users
  useEffect(() => {
    let ignore = false;

    async function loadRecentLinks() {
      if (!isLoggedIn) {
        setRecentLinks([]);
        setLoadingRecent(false);
        return;
      }

      setLoadingRecent(true);
      try {
        const response = await getUserRecentURL();
        const normalized = normalizeRecentLinks(response);

        const enriched = await Promise.all(
          normalized.map(async (entry) => {
            if (entry.id == null) return entry;
            try {
              const fetchedShortUrl = await getShortUrlById(entry.id);
              return {
                ...entry,
                shortUrl: fetchedShortUrl || entry.shortUrl || "",
              };
            } catch {
              return entry;
            }
          })
        );

        if (!ignore) {
          setRecentLinks(enriched);
        }
      } catch {
        // Keep workspace usable if recent links fetch fails
      } finally {
        if (!ignore) setLoadingRecent(false);
      }
    }

    loadRecentLinks();
    return () => {
      ignore = true;
    };
  }, [isLoggedIn]);

  async function handleShorten(e) {
    e.preventDefault();
    const trimmed = originalUrl.trim();

    if (!trimmed) {
      setError("Please paste a URL to shorten.");
      return;
    }

    if (!isValidHttpUrl(trimmed)) {
      setError("Please enter a valid URL starting with http:// or https://");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setCopiedKey("");

      const activeGuestToken = isLoggedIn ? null : getOrCreateGuestToken();
      const response = await shortenURL(trimmed, activeGuestToken);
      const createdPayload =
        response?.data && typeof response.data === "object"
          ? response.data
          : response;

      const generated = createdPayload?.shortUrl || createdPayload?.short_url;
      if (!generated) {
        throw new Error("Short URL was not returned by the server.");
      }

      const createdId =
        createdPayload?.id ?? createdPayload?.url?.id ?? response?.id ?? null;
      const createdQrId =
        createdPayload?.qrCodeId ??
        createdPayload?.qr_code_id ??
        createdPayload?.qrCode?.id ??
        null;
      const createdAtIso =
        createdPayload?.createdAt ||
        createdPayload?.created_at ||
        new Date().toISOString();
      const createdExpiresAt =
        createdPayload?.expiresAt || createdPayload?.expires_at || null;

      let resolvedGenerated = generated;

      if (createdId != null) {
        try {
          const backendShortUrl = await getShortUrlById(createdId);
          if (backendShortUrl) {
            resolvedGenerated = backendShortUrl;
          }
        } catch {
          // Fall back to the shortUrl returned directly by shortenURL
        }
      }

      setShortenedUrl(resolvedGenerated);
      setOriginalUrl("");

      if (isLoggedIn) {
        const newEntryKey = createdId ?? `${Date.now()}`;
        setRecentLinks((prev) => [
          {
            id: createdId,
            keyId: newEntryKey,
            originalUrl: trimmed,
            shortUrl: resolvedGenerated,
            qrCodeId: createdQrId,
            createdAtRaw: createdAtIso,
            expiresAt: createdExpiresAt,
            createdAt: new Date(createdAtIso).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
          },
          ...prev.slice(0, 4),
        ]);
      }
    } catch (err) {
      setError(err?.message || "Failed to shorten URL. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopy(text, key = "main") {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch {
      setError("Unable to copy to clipboard.");
    }
  }

  function handleRedirect() {
    if (!shortenedUrl) return;
    window.open(shortenedUrl, "_blank", "noopener,noreferrer");
  }

  function handleOpenQrPreview(item) {
    if (item?.qrCodeId == null) return;
    setPreviewQr({
      id: item.qrCodeId,
      targetUrl: item.originalUrl || item.shortUrl || "",
      shortUrl: item.shortUrl || "",
      createdAt: item.createdAtRaw || null,
      expiresAt: item.expiresAt || null,
    });
  }

  return (
    <div
      className="min-vh-100 py-5 px-3"
      style={{
        background:
          "linear-gradient(135deg, #f3efff 0%, #f8f7ff 48%, #eef6ff 100%)",
      }}
    >
      <div className="container" style={{ maxWidth: "820px" }}>
        {/* Page Header */}
        <div className="text-center mb-4">
          <span
            className="d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill small fw-semibold mb-3"
            style={{
              backgroundColor: "#ede9fe",
              color: "#6d28d9",
            }}
          >
            <span>URL Shortener Workspace</span>
          </span>

          <h1 className="fw-bold display-6 text-dark mb-2">
            Create &amp; Customize{" "}
            <span style={{ color: "#6d4aff" }}>POCO-LINKs</span>
          </h1>

          <p
            className="text-secondary mx-auto mb-0"
            style={{ maxWidth: "560px", fontSize: "0.98rem" }}
          >
            Turn long destination URLs into clean, shareable links with instant
            copy and one-click QR generation.
          </p>
        </div>

        {/* Main Shortener Card */}
        <div
          className="bg-white p-4 p-md-5 mb-4"
          style={{
            borderRadius: "22px",
            boxShadow: "0 18px 45px rgba(91, 70, 200, 0.08)",
            border: "1px solid rgba(109, 74, 255, 0.08)",
          }}
        >
          <form onSubmit={handleShorten}>
            <div className="d-flex align-items-center justify-content-between mb-2">
              <label
                htmlFor="poco-original-url"
                className="form-label fw-semibold small text-dark m-0"
              >
                Paste Original URL
              </label>
            </div>

            <div className="input-group input-group-lg mb-3">
              <input
                id="poco-original-url"
                type="text"
                className="form-control fs-6"
                placeholder="https://example.com/very/long/url/to-shorten"
                value={originalUrl}
                onChange={(e) => setOriginalUrl(e.target.value)}
                disabled={submitting}
                style={{
                  borderRadius: "12px 0 0 12px",
                  borderColor: "#e2e8f0",
                  padding: "0.85rem 1rem",
                }}
              />
              <button
                type="submit"
                disabled={submitting}
                className="btn text-white fw-semibold px-4 fs-6"
                style={{
                  backgroundColor: "#6d4aff",
                  borderColor: "#6d4aff",
                  borderRadius: "0 12px 12px 0",
                }}
              >
                {submitting ? "Shortening..." : "Shorten URL"}
              </button>
            </div>
          </form>

          {error && (
            <div className="alert alert-danger py-2 px-3 small mb-3" role="alert">
              {error}
            </div>
          )}

          <hr className="my-4" style={{ borderColor: "#eef2f6" }} />

          {/* Shortened Output Row */}
          <div className="mb-4">
            <label className="form-label fw-semibold small text-dark mb-2">
              Your Shortened Link
            </label>

            <div
              className="d-flex flex-column flex-sm-row align-items-stretch align-items-sm-center justify-content-between gap-2 px-3 py-2"
              style={{
                backgroundColor: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                minHeight: "52px",
              }}
            >
              <span
                className={`text-truncate small fw-medium ${
                  shortenedUrl ? "text-dark" : "text-secondary"
                }`}
              >
                {shortenedUrl || "Your shortened POCO-LINK will appear here..."}
              </span>

              <div className="d-flex align-items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  className="btn fw-semibold"
                  onClick={() => handleCopy(shortenedUrl, "main")}
                  disabled={!shortenedUrl}
                  style={{
                    backgroundColor: copiedKey === "main" ? "#bbf7d0" : "#e0f2fe",
                    borderColor: copiedKey === "main" ? "#86efac" : "#bae6fd",
                    color: copiedKey === "main" ? "#166534" : "#075985",
                  }}
                >
                  {copiedKey === "main" ? "Copied! ✓" : "Copy"}
                </button>

                <button
                  type="button"
                  className="btn fw-semibold"
                  onClick={handleRedirect}
                  disabled={!shortenedUrl}
                  style={{
                    backgroundColor: "#fce7f3",
                    borderColor: "#fbcfe8",
                    color: "#9d174d",
                    borderTopRightRadius: "0.75rem",
                    borderBottomRightRadius: "0.75rem",
                  }}
                >
                  Open Link ↗
                </button>

                {shortenedUrl && (
                  <Link
                    to={`/poco-qr-generator?url=${encodeURIComponent(
                      shortenedUrl
                    )}`}
                    className="btn btn-sm fw-medium"
                    style={{
                      backgroundColor: "#f5f3ff",
                      color: "#6d4aff",
                      border: "1px solid #ddd6fe",
                    }}
                  >
                    QR Code
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* How to Use Callout */}
          <div
            className="p-3 p-md-4"
            style={{
              backgroundColor: "#f6f5ff",
              borderRadius: "14px",
              border: "1px solid #ebe8ff",
            }}
          >
            <div className="fw-semibold small text-dark mb-2">
              How to use POCO-LINK
            </div>

            <ol className="list-unstyled m-0 d-grid gap-2 small text-secondary">
              <li className="d-flex align-items-start gap-2">
                <span
                  className="badge rounded-pill"
                  style={{ backgroundColor: "#e0e7ff", color: "#4338ca" }}
                >
                  1
                </span>
                <span>
                  Paste your long destination URL (including{" "}
                  <code>https://</code>) into the input bar above.
                </span>
              </li>
              <li className="d-flex align-items-start gap-2">
                <span
                  className="badge rounded-pill"
                  style={{ backgroundColor: "#dbeafe", color: "#1d4ed8" }}
                >
                  2
                </span>
                <span>
                  Click <strong className="text-dark">Shorten URL</strong> to
                  generate a compact POCO-LINK address.
                </span>
              </li>
              <li className="d-flex align-items-start gap-2">
                <span
                  className="badge rounded-pill"
                  style={{ backgroundColor: "#dcfce7", color: "#15803d" }}
                >
                  3
                </span>
                <span>
                  Hit <strong className="text-dark">Copy</strong> to share it,{" "}
                  <strong className="text-dark">Open Link</strong> to verify the
                  redirect, or <strong className="text-dark">QR Code</strong> to
                  create a scannable code.
                </span>
              </li>
            </ol>
          </div>
        </div>

        {/* Recent Links Section (Logged-In Only, Auth Prompt Otherwise) */}
        <div
          className="bg-white p-4"
          style={{
            borderRadius: "18px",
            boxShadow: "0 10px 30px rgba(91, 70, 200, 0.05)",
            border: "1px solid rgba(109, 74, 255, 0.08)",
          }}
        >
          {!isLoggedIn ? (
            <div className="text-center py-3 px-2">
              <h2 className="h6 fw-bold text-dark mb-1">
                Recent Links Are Available for Signed-In Users
              </h2>
              <p className="text-secondary small mb-3">
                Log in or register to view your recent POCO-LINKs, keep them
                permanently saved, and manage them anytime.
              </p>
              <div className="d-inline-flex align-items-center gap-2">
                <Link
                  to="/login"
                  className="btn btn-sm text-white fw-semibold px-3"
                  style={{
                    backgroundColor: "#6d4aff",
                    borderColor: "#6d4aff",
                    borderRadius: "10px",
                  }}
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="btn btn-sm fw-semibold px-3"
                  style={{
                    backgroundColor: "#f5f3ff",
                    color: "#6d28d9",
                    border: "1px solid #ddd6fe",
                    borderRadius: "10px",
                  }}
                >
                  Register
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div>
                  <h2 className="h6 fw-bold text-dark m-0">
                    Your Recent POCO-LINKs
                  </h2>
                  <p className="text-secondary small m-0">
                    Quick access to your most recently created links
                  </p>
                </div>

                <Link
                  to="/my-links"
                  className="btn btn-sm btn-outline-secondary fw-medium"
                >
                  View All My Links →
                </Link>
              </div>

              {loadingRecent ? (
                <div className="text-center py-3 text-secondary small">
                  Loading your recent links...
                </div>
              ) : recentLinks.length === 0 ? (
                <div className="text-center py-3 text-secondary small">
                  No recent links yet. Shorten your first URL above!
                </div>
              ) : (
                <div className="d-grid gap-2">
                  {recentLinks.map((item) => (
                    <div
                      key={item.keyId}
                      className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 p-3 rounded-3"
                      style={{
                        backgroundColor: "#f8fafc",
                        border: "1px solid #e2e8f0",
                      }}
                    >
                      <div className="overflow-hidden">
                        <div className="d-flex align-items-center gap-2">
                          {item.shortUrl ? (
                            <a
                              href={item.shortUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="fw-semibold small text-decoration-none text-truncate"
                              style={{ color: "#6d4aff" }}
                            >
                              {item.shortUrl}
                            </a>
                          ) : (
                            <span className="text-secondary small">—</span>
                          )}
                          {item.createdAt && (
                            <span
                              className="text-secondary"
                              style={{ fontSize: "0.75rem" }}
                            >
                              - {item.createdAt}
                            </span>
                          )}
                        </div>
                        <div
                          className="text-secondary small text-truncate"
                          style={{ maxWidth: "280px" }}
                        >
                          {item.originalUrl}
                        </div>
                      </div>

                      <div className="d-flex align-items-center gap-2 flex-shrink-0">
                        <button
                          type="button"
                          disabled={!item.shortUrl}
                          onClick={() => handleCopy(item.shortUrl, item.keyId)}
                          className="btn btn-sm btn-light border"
                        >
                          {copiedKey === item.keyId ? "Copied!" : "Copy"}
                        </button>
                        {item.qrCodeId != null && (
                          <button
                            type="button"
                            onClick={() => handleOpenQrPreview(item)}
                            className="btn btn-sm btn-light border"
                          >
                            QR
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* QR Preview Popup Modal */}
      {previewQr && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
          style={{
            backgroundColor: "rgba(15, 23, 42, 0.55)",
            zIndex: 1050,
          }}
          onClick={() => setPreviewQr(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="recent-qr-preview-modal-title"
        >
          <div
            className="bg-white p-4 p-md-5 w-100"
            style={{
              maxWidth: "480px",
              borderRadius: "20px",
              boxShadow: "0 24px 60px rgba(15, 23, 42, 0.25)",
              border: "1px solid rgba(109, 74, 255, 0.12)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="d-flex align-items-center justify-content-between mb-3">
              <h2
                id="recent-qr-preview-modal-title"
                className="h5 fw-bold text-dark m-0"
              >
                QR Code #{previewQr.id}
              </h2>
              <button
                type="button"
                className="btn-close"
                aria-label="Close"
                onClick={() => setPreviewQr(null)}
              />
            </div>

            <div
              className="d-flex align-items-center justify-content-center p-4 mb-4 mx-auto"
              style={{
                backgroundColor: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "16px",
                width: "220px",
                height: "220px",
              }}
            >
              <img
                src={getQrImageUrl(previewQr.id)}
                alt={`QR code #${previewQr.id}`}
                style={{
                  width: "180px",
                  height: "180px",
                  objectFit: "contain",
                }}
              />
            </div>

            <div className="d-grid gap-2 small mb-4">
              <div>
                <div className="text-secondary" style={{ fontSize: "0.75rem" }}>
                  Target URL
                </div>
                <div className="fw-medium text-dark text-break">
                  {previewQr.targetUrl || "—"}
                </div>
              </div>

              <div>
                <div className="text-secondary" style={{ fontSize: "0.75rem" }}>
                  Linked Short URL
                </div>
                {previewQr.shortUrl ? (
                  <a
                    href={previewQr.shortUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="fw-semibold text-decoration-none text-break"
                    style={{ color: "#6d4aff" }}
                  >
                    {previewQr.shortUrl}
                  </a>
                ) : (
                  <div className="text-secondary">—</div>
                )}
              </div>

              <div className="d-flex flex-wrap gap-4 pt-1">
                <div>
                  <div
                    className="text-secondary"
                    style={{ fontSize: "0.75rem" }}
                  >
                    Created
                  </div>
                  <div className="fw-medium text-dark">
                    {formatCreatedDate(previewQr.createdAt)}
                  </div>
                </div>

                {previewQr.expiresAt && (
                  <div>
                    <div
                      className="text-secondary"
                      style={{ fontSize: "0.75rem" }}
                    >
                      Expires
                    </div>
                    <div className="fw-medium text-dark">
                      {formatCreatedDate(previewQr.expiresAt)}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="d-flex flex-wrap justify-content-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewQr(null)}
                className="btn btn-sm btn-light border px-3"
                style={{ borderRadius: "10px" }}
              >
                Close
              </button>
              <a
                href={getQrImageUrl(previewQr.id, { download: true })}
                className="btn btn-sm text-white fw-semibold px-3"
                style={{
                  backgroundColor: "#6d4aff",
                  borderColor: "#6d4aff",
                  borderRadius: "10px",
                }}
              >
                Download PNG ↓
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}