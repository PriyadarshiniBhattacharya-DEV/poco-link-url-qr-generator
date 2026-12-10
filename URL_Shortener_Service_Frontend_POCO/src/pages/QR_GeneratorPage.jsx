import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  generateQrCode,
  getMyRecentQrCodes,
  deleteQrCode,
  getQrImageUrl,
  getQrScanUrl,
  getQrShortUrl,
} from "../services/api";

function normalizeUrl(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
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

function formatDate(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function QR_GeneratorPage() {
  const { isLoggedIn } = useAuth();
  const [searchParams] = useSearchParams();

  const [targetUrl, setTargetUrl] = useState(() => searchParams.get("url") || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [activeQr, setActiveQr] = useState(null);
  const [copiedKey, setCopiedKey] = useState("");
  const [recentQrs, setRecentQrs] = useState([]);
  const [recentShortUrls, setRecentShortUrls] = useState({});
  const [loadingRecent, setLoadingRecent] = useState(false);
  const [previewQr, setPreviewQr] = useState(null);

  useEffect(() => {
    const incomingUrl = searchParams.get("url");
    if (incomingUrl) {
      setTargetUrl(incomingUrl);
      setActiveQr(null);
    }
  }, [searchParams]);

  useEffect(() => {
    let ignore = false;

    async function fetchShortUrlsForList(items) {
      const validItems = items.filter((qr) => qr?.id != null);
      if (validItems.length === 0) {
        if (!ignore) setRecentShortUrls({});
        return;
      }

      const pairs = await Promise.all(
        validItems.map(async (qr) => {
          try {
            const backendShortUrl = await getQrShortUrl(qr.id);
            return [String(qr.id), backendShortUrl || ""];
          } catch {
            return [String(qr.id), ""];
          }
        })
      );

      if (!ignore) {
        setRecentShortUrls(Object.fromEntries(pairs));
      }
    }

    async function loadRecentQrs() {
      if (!isLoggedIn) {
        setRecentQrs([]);
        setRecentShortUrls({});
        setLoadingRecent(false);
        return;
      }

      setLoadingRecent(true);
      try {
        const res = await getMyRecentQrCodes();
        const list = Array.isArray(res) ? res : res?.qrs || [];
        if (!ignore) {
          setRecentQrs(list);
          await fetchShortUrlsForList(list);
        }
      } catch {
        // Keep page usable even if recent history fetch fails
      } finally {
        if (!ignore) setLoadingRecent(false);
      }
    }

    loadRecentQrs();
    return () => {
      ignore = true;
    };
  }, [isLoggedIn]);

  useEffect(() => {
    if (!previewQr) return;
    function handleKeyDown(e) {
      if (e.key === "Escape") {
        setPreviewQr(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewQr]);

  async function handleGenerate(e) {
    e.preventDefault();
    setError("");
    setCopiedKey("");

    const candidate = normalizeUrl(targetUrl);
    if (!candidate) {
      setError("Please paste a destination URL to generate a QR code.");
      return;
    }

    try {
      new URL(candidate);
    } catch {
      setError("Please enter a valid URL (e.g., https://example.com).");
      return;
    }

    setSubmitting(true);
    try {
      const guestToken = !isLoggedIn ? getOrCreateGuestToken() : null;
      const response = await generateQrCode(
        {
          url: candidate,
          ...(guestToken ? { guestIdentifier: guestToken } : {}),
        },
        guestToken
      );

      const created = response?.qr || response;
      if (!created?.id) {
        throw new Error("Server did not return a generated QR code.");
      }

      setActiveQr(created);
      setTargetUrl(created.targetUrl || candidate);

      if (isLoggedIn) {
        setRecentQrs((prev) =>
          [created, ...prev.filter((item) => item.id !== created.id)].slice(0, 5)
        );
        try {
          const backendShortUrl = await getQrShortUrl(created.id);
          setRecentShortUrls((prev) => ({
            ...prev,
            [String(created.id)]: backendShortUrl || "",
          }));
        } catch {
          setRecentShortUrls((prev) => ({
            ...prev,
            [String(created.id)]: "",
          }));
        }
      }
    } catch (err) {
      setError(err?.message || "Failed to generate QR code. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyUrl(text, key = "main") {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch {
      setError("Unable to copy URL to clipboard.");
    }
  }

  async function handleDelete(qrId) {
    try {
      await deleteQrCode(qrId);
      setRecentQrs((prev) => prev.filter((item) => item.id !== qrId));
      setRecentShortUrls((prev) => {
        const next = { ...prev };
        delete next[String(qrId)];
        return next;
      });
      if (activeQr?.id === qrId) {
        setActiveQr(null);
      }
      if (previewQr?.id === qrId) {
        setPreviewQr(null);
      }
    } catch (err) {
      setError(err?.message || "Could not delete QR code.");
    }
  }

  const previewImageSrc = activeQr ? getQrImageUrl(activeQr.id) : "";
  const downloadImageHref = activeQr
    ? getQrImageUrl(activeQr.id, { download: true })
    : "#";
  const trackedScanHref = activeQr ? getQrScanUrl(activeQr.id) : "#";

  const modalShortUrl =
    previewQr?.id != null ? recentShortUrls[String(previewQr.id)] || "" : "";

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
            <span>QR Generator Workspace</span>
          </span>

          <h1 className="fw-bold display-6 text-dark mb-2">
            Generate Instant{" "}
            <span style={{ color: "#6d4aff" }}>POCO-QR</span> Codes
          </h1>

          <p
            className="text-secondary mx-auto mb-0"
            style={{ maxWidth: "560px", fontSize: "0.98rem" }}
          >
            Convert any destination link or POCO-LINK into a crisp 300×300 PNG
            QR code ready to scan, share, or download in one click.
          </p>
        </div>

        {/* Main QR Generator Card */}
        <div
          className="bg-white p-4 p-md-5 mb-4"
          style={{
            borderRadius: "22px",
            boxShadow: "0 18px 45px rgba(91, 70, 200, 0.08)",
            border: "1px solid rgba(109, 74, 255, 0.08)",
          }}
        >
          <form onSubmit={handleGenerate}>
            <div className="d-flex align-items-center justify-content-between mb-2">
              <label
                htmlFor="poco-qr-url"
                className="form-label fw-semibold small text-dark m-0"
              >
                Paste Destination or Shortened URL
              </label>

              <Link
                to="/poco-url-shortener"
                className="btn btn-link btn-sm text-decoration-none p-0 fw-medium"
                style={{ color: "#6d4aff" }}
              >
                Need a short link first? →
              </Link>
            </div>

            <div className="input-group input-group-lg mb-3">
              <input
                id="poco-qr-url"
                type="text"
                className="form-control fs-6"
                placeholder="https://example.com/your-destination-link"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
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
                {submitting ? "Generating..." : "Generate QR"}
              </button>
            </div>
          </form>

          {error && (
            <div className="alert alert-danger py-2 px-3 small mb-3" role="alert">
              {error}
            </div>
          )}

          <hr className="my-4" style={{ borderColor: "#eef2f6" }} />

          {/* QR Preview & Actions Section */}
          <div className="mb-4">
            <label className="form-label fw-semibold small text-dark mb-2">
              Your Generated QR Code
            </label>

            <div
              className="p-4 d-flex flex-column flex-md-row align-items-center gap-4"
              style={{
                backgroundColor: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: "16px",
              }}
            >
              {/* QR Preview Box */}
              <div
                className="bg-white d-flex align-items-center justify-content-center flex-shrink-0"
                style={{
                  width: "196px",
                  height: "196px",
                  borderRadius: "14px",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 6px 18px rgba(15, 23, 42, 0.04)",
                }}
              >
                {activeQr ? (
                  <img
                    src={previewImageSrc}
                    alt={`QR code for ${activeQr.targetUrl}`}
                    style={{
                      width: "172px",
                      height: "172px",
                      objectFit: "contain",
                    }}
                  />
                ) : (
                  <span className="text-secondary small text-center px-3">
                    Your QR preview will appear here...
                  </span>
                )}
              </div>

              {/* QR Details & Action Buttons */}
              <div className="flex-grow-1 w-100 overflow-hidden">
                <div className="small text-secondary mb-1">Encoded Destination</div>
                <div
                  className={`fw-medium small text-truncate mb-3 ${
                    activeQr ? "text-dark" : "text-secondary"
                  }`}
                >
                  {activeQr
                    ? activeQr.targetUrl
                    : "Paste a URL above and click Generate QR"}
                </div>

                <div className="d-flex flex-wrap align-items-center gap-2">
                  <a
                    href={downloadImageHref}
                    onClick={(e) => {
                      if (!activeQr) e.preventDefault();
                    }}
                    aria-disabled={!activeQr}
                    className={`btn btn-sm fw-semibold px-3 ${
                      !activeQr ? "disabled" : ""
                    }`}
                    style={{
                      backgroundColor: activeQr ? "#6d4aff" : "#e2e8f0",
                      color: activeQr ? "#ffffff" : "#94a3b8",
                      borderRadius: "10px",
                    }}
                  >
                    Download PNG ↓
                  </a>

                  <button
                    type="button"
                    disabled={!activeQr}
                    onClick={() => handleCopyUrl(activeQr?.targetUrl, "main")}
                    className="btn btn-sm fw-medium"
                    style={{
                      backgroundColor: activeQr ? "#eef2ff" : "#f1f5f9",
                      color: activeQr ? "#4f46e5" : "#94a3b8",
                      border: "1px solid #e0e7ff",
                      borderRadius: "10px",
                    }}
                  >
                    {copiedKey === "main" ? "Copied!" : "Copy URL"}
                  </button>

                  <a
                    href={trackedScanHref}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => {
                      if (!activeQr) e.preventDefault();
                    }}
                    aria-disabled={!activeQr}
                    className={`btn btn-sm fw-medium ${
                      !activeQr ? "disabled" : ""
                    }`}
                    style={{
                      backgroundColor: activeQr ? "#fff1f2" : "#f8fafc",
                      color: activeQr ? "#e11d48" : "#cbd5e1",
                      border: "1px solid #ffe4e6",
                      borderRadius: "10px",
                    }}
                  >
                    Test Scan ↗
                  </a>
                </div>

                <div className="text-secondary mt-3" style={{ fontSize: "0.78rem" }}>
                  Standard 300×300 px high-contrast PNG
                </div>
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
              How to use POCO-QR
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
                  Paste any website URL or shortened POCO-LINK into the input
                  bar above.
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
                  Click <strong className="text-dark">Generate QR</strong> to
                  create a scannable 300×300 PNG code instantly.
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
                  Use <strong className="text-dark">Download PNG</strong> to
                  save the image file, or <strong className="text-dark">Test Scan</strong>{" "}
                  to open the destination link.
                </span>
              </li>
            </ol>
          </div>
        </div>

        {/* Recent QR Codes Section (Logged-In Only, Auth Prompt Otherwise) */}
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
                Recent QR Codes Are Available for Signed-In Users
              </h2>
              <p className="text-secondary small mb-3">
                Log in or register to view your recent QR codes, keep them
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
                    Your Recent QR Codes
                  </h2>
                  <p className="text-secondary small m-0">
                    Your 5 most recently generated QR codes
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
                  Loading your recent QR codes...
                </div>
              ) : recentQrs.length === 0 ? (
                <div className="text-center py-3 text-secondary small">
                  No recent QR codes yet. Generate your first QR code above!
                </div>
              ) : (
                <div className="d-grid gap-2">
                  {recentQrs.map((item) => {
                    const itemShortUrl =
                      item?.id != null ? recentShortUrls[String(item.id)] || "" : "";

                    return (
                      <div
                        key={item.id}
                        className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 p-3 rounded-3"
                        style={{
                          backgroundColor:
                            previewQr?.id === item.id ? "#f5f3ff" : "#f8fafc",
                          border:
                            previewQr?.id === item.id
                              ? "1px solid #ddd6fe"
                              : "1px solid #e2e8f0",
                        }}
                      >
                        <div className="d-flex align-items-center gap-3 overflow-hidden">
                          <img
                            src={getQrImageUrl(item.id)}
                            alt="QR thumbnail"
                            className="rounded border bg-white flex-shrink-0"
                            style={{
                              width: "44px",
                              height: "44px",
                              objectFit: "contain",
                            }}
                          />
                          <div className="overflow-hidden">
                            <div className="fw-semibold small text-dark text-truncate" style={{ maxWidth: "280px" }}>
                              {item.targetUrl}
                            </div>
                            {itemShortUrl && (
                              <a
                                href={itemShortUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="d-block small text-truncate text-decoration-none fw-medium"
                                style={{ color: "#6d4aff", fontSize: "0.78rem" }}
                              >
                                {itemShortUrl}
                              </a>
                            )}
                            <div
                              className="text-secondary"
                              style={{ fontSize: "0.75rem" }}
                            >
                              {itemShortUrl
                                ? "Linked to POCO-LINK"
                                : "Direct URL QR"}
                              {item.createdAt
                                ? ` • ${new Date(
                                    item.createdAt
                                  ).toLocaleDateString()}`
                                : ""}
                            </div>
                          </div>
                        </div>

                        <div className="d-flex align-items-center gap-2 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewQr(item)}
                            className="btn btn-sm btn-light border"
                          >
                            Preview
                          </button>

                          <a
                            href={getQrImageUrl(item.id, { download: true })}
                            className="btn btn-sm btn-light border"
                          >
                            Download
                          </a>

                          {/* <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            className="btn btn-sm btn-outline-danger"
                          >
                            Delete
                          </button> */}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Recent QR Preview Popup Modal */}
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
          aria-labelledby="recent-qr-preview-title"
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
                id="recent-qr-preview-title"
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
                {modalShortUrl ? (
                  <a
                    href={modalShortUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="fw-semibold text-decoration-none text-break"
                    style={{ color: "#6d4aff" }}
                  >
                    {modalShortUrl}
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
                    {formatDate(previewQr.createdAt)}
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
                      {formatDate(previewQr.expiresAt)}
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