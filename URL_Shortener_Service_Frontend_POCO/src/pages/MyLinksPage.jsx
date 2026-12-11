import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  getUserURL,
  deleteURL,
  getMyQrCodes,
  deleteQrCode,
  getQrImageUrl,
  getShortUrlById,
  getQrShortUrl,
} from "../services/api";
import { useAuth } from "../context/AuthContext";

function formatCreatedDate(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function sortLatestFirst(items) {
  return [...items].sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;

    if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeB !== timeA) {
      return timeB - timeA;
    }

    const idA = Number(a.id);
    const idB = Number(b.id);
    if (!Number.isNaN(idA) && !Number.isNaN(idB)) {
      return idB - idA;
    }

    return 0;
  });
}

function normalizeUrlList(response) {
  const raw = Array.isArray(response)
    ? response
    : response?.urls || response?.data || [];

  const mapped = raw.map((item, idx) => {
    const shortCode = item.shortCode || item.short_code || "";
    const shortUrl = item.shortUrl || item.short_url || "";

    return {
      id: item.id ?? null,
      keyId: item.id ?? shortCode ?? `url_${idx}`,
      shortCode,
      originalUrl: item.originalUrl || item.original_url || "",
      shortUrl,
      createdAt: item.createdAt || item.created_at || null,
      expiresAt: item.expiresAt || item.expires_at || null,
    };
  });

  return sortLatestFirst(mapped);
}

function normalizeQrList(response) {
  const raw = Array.isArray(response)
    ? response
    : response?.qrs || response?.data || [];

  const mapped = raw.map((item, idx) => {
    const nestedShortUrl =
      item.shortUrl && typeof item.shortUrl === "object" ? item.shortUrl : null;
    const shortCode =
      item.shortCode ||
      item.short_code ||
      nestedShortUrl?.shortCode ||
      nestedShortUrl?.short_code ||
      "";
    const shortUrl =
      item.short_url ||
      nestedShortUrl?.shortUrl ||
      nestedShortUrl?.short_url ||
      "";

    return {
      id: item.id ?? null,
      keyId: item.id ?? `qr_${idx}`,
      targetUrl: item.targetUrl || item.target_url || item.url || "",
      shortUrlId:
        item.shortUrlId ??
        item.short_url_id ??
        item.urlShortenerId ??
        nestedShortUrl?.id ??
        null,
      shortCode,
      shortUrl,
      createdAt: item.createdAt || item.created_at || null,
      expiresAt: item.expiresAt || item.expires_at || null,
    };
  });

  return sortLatestFirst(mapped);
}

export default function MyLinksPage() {
  const { isLoggedIn, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("links"); // "links" | "qrs"
  const [links, setLinks] = useState([]);
  const [qrCodes, setQrCodes] = useState([]);
  const [urlShortUrls, setUrlShortUrls] = useState({});
  const [qrShortUrls, setQrShortUrls] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [previewQr, setPreviewQr] = useState(null);

  const loadAllAssets = useCallback(async () => {
    if (authLoading) return;

    if (!isLoggedIn) {
      setLinks([]);
      setQrCodes([]);
      setUrlShortUrls({});
      setQrShortUrls({});
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const [urlsRes, qrsRes] = await Promise.all([
        getUserURL(),
        getMyQrCodes(),
      ]);

      const normalizedUrls = normalizeUrlList(urlsRes);
      const normalizedQrs = normalizeQrList(qrsRes);

      setLinks(normalizedUrls);
      setQrCodes(normalizedQrs);

      const urlItemsWithId = normalizedUrls.filter((link) => link.id != null);
      const qrItemsWithId = normalizedQrs.filter((qr) => qr.id != null);

      const [urlPairs, qrPairs] = await Promise.all([
        Promise.all(
          urlItemsWithId.map(async (link) => {
            try {
              const fetchedShortUrl = await getShortUrlById(link.id);
              return [String(link.id), fetchedShortUrl || link.shortUrl || ""];
            } catch {
              return [String(link.id), link.shortUrl || ""];
            }
          })
        ),
        Promise.all(
          qrItemsWithId.map(async (qr) => {
            try {
              const fetchedShortUrl = await getQrShortUrl(qr.id);
              return [String(qr.id), fetchedShortUrl || qr.shortUrl || ""];
            } catch {
              return [String(qr.id), qr.shortUrl || ""];
            }
          })
        ),
      ]);

      setUrlShortUrls(Object.fromEntries(urlPairs));
      setQrShortUrls(Object.fromEntries(qrPairs));
    } catch (err) {
      if (err?.isAuthExpired || err?.status === 401 || err?.status === 403) {
        return; // AuthContext resets profile -> MyLinksPage shows sign-in card
      }
      setError(err?.message || "Failed to load your saved links and QR codes.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, isLoggedIn]);

  useEffect(() => {
    loadAllAssets();
  }, [loadAllAssets]);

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

  const qrLookup = useMemo(() => {
    const byId = new Map();
    const byUrl = new Map();

    for (const qr of qrCodes) {
      if (qr.shortUrlId != null && !byId.has(String(qr.shortUrlId))) {
        byId.set(String(qr.shortUrlId), qr);
      }
      if (qr.targetUrl) {
        const normalizedTarget = qr.targetUrl.trim();
        if (!byUrl.has(normalizedTarget)) {
          byUrl.set(normalizedTarget, qr);
        }
      }
    }

    return { byId, byUrl };
  }, [qrCodes]);

  const urlLookup = useMemo(() => {
    const byId = new Map();
    const byOriginalUrl = new Map();

    for (const link of links) {
      const resolvedLinkShortUrl =
        (link.id != null ? urlShortUrls[String(link.id)] : "") ||
        link.shortUrl ||
        "";
      const enrichedLink = { ...link, shortUrl: resolvedLinkShortUrl };

      if (link.id != null && !byId.has(String(link.id))) {
        byId.set(String(link.id), enrichedLink);
      }
      if (link.originalUrl) {
        const key = link.originalUrl.trim();
        if (!byOriginalUrl.has(key)) {
          byOriginalUrl.set(key, enrichedLink);
        }
      }
    }

    return { byId, byOriginalUrl };
  }, [links, urlShortUrls]);

  async function handleCopy(text, key) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 2000);
    } catch {
      setError("Unable to copy to clipboard.");
    }
  }

  async function handleDeleteLink(link) {
    if (!link?.shortCode) return;
    setBusyId(`del_url_${link.shortCode}`);
    setError("");
    try {
      await deleteURL(link.shortCode);
      setLinks((prev) =>
        prev.filter((item) => item.shortCode !== link.shortCode)
      );
      if (link.id != null) {
        setUrlShortUrls((prev) => {
          const next = { ...prev };
          delete next[String(link.id)];
          return next;
        });
      }
    } catch (err) {
      setError(err?.message || "Failed to delete short link.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteQr(qrId) {
    if (qrId == null) return;
    setBusyId(`del_qr_${qrId}`);
    setError("");
    try {
      await deleteQrCode(qrId);
      setQrCodes((prev) => prev.filter((item) => item.id !== qrId));
      setQrShortUrls((prev) => {
        const next = { ...prev };
        delete next[String(qrId)];
        return next;
      });
      if (previewQr?.id === qrId) {
        setPreviewQr(null);
      }
    } catch (err) {
      setError(err?.message || "Failed to delete QR code.");
    } finally {
      setBusyId(null);
    }
  }

  if (!authLoading && !isLoggedIn) {
    return (
      <div
        className="min-vh-100 py-5 px-3 d-flex align-items-center"
        style={{
          background:
            "linear-gradient(135deg, #f3efff 0%, #f8f7ff 48%, #eef6ff 100%)",
        }}
      >
        <div className="container" style={{ maxWidth: "540px" }}>
          <div
            className="bg-white p-4 p-md-5 text-center"
            style={{
              borderRadius: "20px",
              boxShadow: "0 18px 45px rgba(91, 70, 200, 0.08)",
              border: "1px solid rgba(109, 74, 255, 0.08)",
            }}
          >
            <h1 className="h4 fw-bold text-dark mb-2">
              Sign In to View Your Saved Links &amp; QR Codes
            </h1>
            <p className="text-secondary small mb-4">
              Log in or create an account to manage all your shortened URLs,
              QR codes, and detailed click/scan analytics.
            </p>
            <div className="d-flex justify-content-center gap-2">
              <Link
                to="/login"
                className="btn text-white fw-semibold px-4"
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
                className="btn fw-semibold px-4"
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
        </div>
      </div>
    );
  }

  const tabs = [
    { key: "links", label: "Links", count: links.length },
    { key: "qrs", label: "QR Codes", count: qrCodes.length },
  ];

  return (
    <div
      className="min-vh-100 py-5 px-3"
      style={{
        background:
          "linear-gradient(135deg, #f3efff 0%, #f8f7ff 48%, #eef6ff 100%)",
      }}
    >
      <div className="container" style={{ maxWidth: "1140px" }}>
        {/* Page Header */}
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
          <div>
            <span
              className="d-inline-block px-3 py-1 rounded-pill small fw-semibold mb-2"
              style={{ backgroundColor: "#ede9fe", color: "#6d28d9" }}
            >
              Workspace Library
            </span>
            <h1 className="h3 fw-bold text-dark m-0">My Links &amp; QR Codes</h1>
          </div>

          <div className="d-flex flex-wrap gap-2">
            <Link
              to="/poco-url-shortener"
              className="btn btn-sm text-white fw-semibold px-3 py-2"
              style={{
                backgroundColor: "#6d4aff",
                borderColor: "#6d4aff",
                borderRadius: "10px",
              }}
            >
              + New Short URL
            </Link>
            <Link
              to="/poco-qr-generator"
              className="btn btn-sm fw-semibold px-3 py-2"
              style={{
                backgroundColor: "#ffffff",
                color: "#6d4aff",
                border: "1px solid #ddd6fe",
                borderRadius: "10px",
              }}
            >
              + New QR Code
            </Link>
          </div>
        </div>

        {error && (
          <div className="alert alert-danger py-2 px-3 small mb-4" role="alert">
            {error}
          </div>
        )}

        {/* Main Card with Navbar-Style Switcher */}
        <div
          className="bg-white p-4"
          style={{
            borderRadius: "20px",
            boxShadow: "0 14px 36px rgba(91, 70, 200, 0.06)",
            border: "1px solid rgba(109, 74, 255, 0.08)",
          }}
        >
          {/* Tab Bar with Centered Pill Under-Marker */}
          <div
            className="d-flex align-items-center gap-4 border-bottom mb-4"
            role="tablist"
            aria-label="Asset type switcher"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.key)}
                  className={`btn btn-link text-decoration-none position-relative px-1 pt-1 pb-3 d-inline-flex align-items-center gap-2 ${
                    isActive ? "text-dark fw-semibold" : "text-secondary"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className="badge rounded-pill"
                    style={{
                      backgroundColor: isActive ? "#ede9fe" : "#f1f5f9",
                      color: isActive ? "#6d28d9" : "#64748b",
                      fontSize: "0.75rem",
                    }}
                  >
                    {tab.count}
                  </span>

                  {isActive && (
                    <span
                      className="position-absolute bottom-0 start-50 translate-middle-x rounded-pill"
                      style={{
                        width: "28px",
                        height: "3px",
                        backgroundColor: "#6d4aff",
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="text-center py-5 text-secondary small">
              Loading your {activeTab === "links" ? "links" : "QR codes"}...
            </div>
          ) : activeTab === "links" ? (
            /* ==================== TAB 1: SHORTENED LINKS ==================== */
            links.length === 0 ? (
              <div className="text-center py-5">
                <p className="text-secondary small mb-3">
                  You haven&apos;t created any shortened URLs yet.
                </p>
                <Link
                  to="/poco-url-shortener"
                  className="btn btn-sm text-white fw-semibold px-3"
                  style={{
                    backgroundColor: "#6d4aff",
                    borderColor: "#6d4aff",
                    borderRadius: "10px",
                  }}
                >
                  Create Your First Short Link
                </Link>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-secondary text-uppercase">
                      <th scope="col">Original URL</th>
                      <th scope="col">Short URL</th>
                      <th scope="col">QR Code</th>
                      <th scope="col">Created</th>
                      <th scope="col" className="text-end">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {links.map((link) => {
                      const resolvedShortUrl =
                        (link.id != null ? urlShortUrls[String(link.id)] : "") ||
                        link.shortUrl ||
                        "";
                      const linkedQr =
                        qrLookup.byId.get(String(link.id)) ||
                        qrLookup.byUrl.get((link.originalUrl || "").trim()) ||
                        (resolvedShortUrl
                          ? qrLookup.byUrl.get(resolvedShortUrl.trim())
                          : null) ||
                        null;
                      const isDeleting = busyId === `del_url_${link.shortCode}`;
                      const qrTargetParam = encodeURIComponent(
                        link.originalUrl || resolvedShortUrl || ""
                      );

                      return (
                        <tr key={link.keyId}>
                          {/* Original URL */}
                          <td style={{ maxWidth: "280px" }}>
                            <span
                              title={link.originalUrl || undefined}
                              className="d-block text-truncate text-dark small fw-medium"
                            >
                              {link.originalUrl || "—"}
                            </span>
                          </td>

                          {/* Short URL */}
                          <td>
                            {resolvedShortUrl ? (
                              <div className="d-flex align-items-center gap-2">
                                <a
                                  href={resolvedShortUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="small fw-semibold text-decoration-none"
                                  style={{ color: "#6d4aff" }}
                                >
                                  {resolvedShortUrl}
                                </a>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopy(
                                      resolvedShortUrl,
                                      `url_${link.keyId}`
                                    )
                                  }
                                  className="btn btn-sm btn-light border py-0 px-2"
                                  style={{ fontSize: "0.75rem" }}
                                >
                                  {copiedKey === `url_${link.keyId}`
                                    ? "Copied!"
                                    : "Copy"}
                                </button>
                              </div>
                            ) : (
                              <span className="text-secondary small">—</span>
                            )}
                          </td>

                          {/* QR Code */}
                          <td>
                            {linkedQr ? (
                              <div className="d-flex align-items-center gap-2">
                                <img
                                  src={getQrImageUrl(linkedQr.id)}
                                  alt="Linked QR"
                                  className="rounded border bg-white"
                                  style={{
                                    width: "40px",
                                    height: "40px",
                                    objectFit: "contain",
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewQr({
                                      id: linkedQr.id,
                                      targetUrl:
                                        linkedQr.targetUrl || link.originalUrl,
                                      shortUrl:
                                        (linkedQr.id != null
                                          ? qrShortUrls[String(linkedQr.id)]
                                          : "") ||
                                        linkedQr.shortUrl ||
                                        resolvedShortUrl,
                                      createdAt:
                                        linkedQr.createdAt || link.createdAt,
                                      expiresAt:
                                        linkedQr.expiresAt || link.expiresAt,
                                    })
                                  }
                                  className="btn btn-sm btn-light border py-0 px-2"
                                  style={{ fontSize: "0.75rem" }}
                                >
                                  Preview
                                </button>
                              </div>
                            ) : (
                              <Link
                                to={`/poco-qr-generator?url=${qrTargetParam}`}
                                className="btn btn-sm fw-medium text-decoration-none"
                                style={{
                                  backgroundColor: "#f5f3ff",
                                  color: "#6d4aff",
                                  border: "1px solid #ddd6fe",
                                  fontSize: "0.78rem",
                                }}
                              >
                                Create QR
                              </Link>
                            )}
                          </td>

                          {/* Created Date */}
                          <td className="small text-secondary text-nowrap">
                            {formatCreatedDate(link.createdAt)}
                          </td>

                          {/* Actions */}
                          <td className="text-end text-nowrap">
                            <div className="d-inline-flex align-items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `/analytics/url/${encodeURIComponent(
                                      link.shortCode
                                    )}`
                                  )
                                }
                                className="btn btn-sm text-white fw-semibold"
                                style={{
                                  backgroundColor: "#6d4aff",
                                  borderColor: "#6d4aff",
                                }}
                              >
                                Show Analytics
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleDeleteLink(link)}
                                className="btn btn-sm btn-outline-danger"
                              >
                                {isDeleting ? "..." : "Delete"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : /* ==================== TAB 2: QR CODES ==================== */
          qrCodes.length === 0 ? (
            <div className="text-center py-5">
              <p className="text-secondary small mb-3">
                You haven&apos;t generated any QR codes yet.
              </p>
              <Link
                to="/poco-qr-generator"
                className="btn btn-sm text-white fw-semibold px-3"
                style={{
                  backgroundColor: "#6d4aff",
                  borderColor: "#6d4aff",
                  borderRadius: "10px",
                }}
              >
                Generate Your First QR Code
              </Link>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-secondary text-uppercase">
                    <th scope="col">QR Code</th>
                    <th scope="col">Original URL</th>
                    <th scope="col">Short URL</th>
                    <th scope="col">Created</th>
                    <th scope="col" className="text-end">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {qrCodes.map((qr) => {
                    const linkedUrl =
                      (qr.shortUrlId != null
                        ? urlLookup.byId.get(String(qr.shortUrlId))
                        : null) ||
                      (qr.targetUrl
                        ? urlLookup.byOriginalUrl.get(qr.targetUrl.trim())
                        : null) ||
                      null;
                    const resolvedShortUrl =
                      (qr.id != null ? qrShortUrls[String(qr.id)] : "") ||
                      linkedUrl?.shortUrl ||
                      qr.shortUrl ||
                      "";
                    const isDeleting = busyId === `del_qr_${qr.id}`;

                    return (
                      <tr key={qr.keyId}>
                        {/* QR Code Preview */}
                        <td>
                          {qr.id != null ? (
                            <div className="d-flex align-items-center gap-2">
                              <img
                                src={getQrImageUrl(qr.id)}
                                alt={`QR #${qr.id}`}
                                className="rounded border bg-white"
                                style={{
                                  width: "44px",
                                  height: "44px",
                                  objectFit: "contain",
                                }}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewQr({
                                    id: qr.id,
                                    targetUrl: qr.targetUrl,
                                    shortUrl: resolvedShortUrl,
                                    createdAt: qr.createdAt,
                                    expiresAt: qr.expiresAt,
                                  })
                                }
                                className="btn btn-sm btn-light border py-0 px-2"
                                style={{ fontSize: "0.75rem" }}
                              >
                                Preview
                              </button>
                            </div>
                          ) : (
                            <span className="text-secondary small">—</span>
                          )}
                        </td>

                        {/* Original URL */}
                        <td style={{ maxWidth: "280px" }}>
                          <span
                            title={qr.targetUrl || undefined}
                            className="d-block text-truncate text-dark small fw-medium"
                          >
                            {qr.targetUrl || "—"}
                          </span>
                        </td>

                        {/* Short URL */}
                        <td>
                          {resolvedShortUrl ? (
                            <div className="d-flex align-items-center gap-2">
                              <a
                                href={resolvedShortUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="small fw-semibold text-decoration-none"
                                style={{ color: "#6d4aff" }}
                              >
                                {resolvedShortUrl}
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(
                                    resolvedShortUrl,
                                    `qr_url_${qr.keyId}`
                                  )
                                }
                                className="btn btn-sm btn-light border py-0 px-2"
                                style={{ fontSize: "0.75rem" }}
                              >
                                {copiedKey === `qr_url_${qr.keyId}`
                                  ? "Copied!"
                                  : "Copy"}
                              </button>
                            </div>
                          ) : (
                            <Link
                                to={`/poco-url-shortener?url=${encodeURIComponent(qr.targetUrl || "")}`}
                                className="btn btn-sm fw-medium text-decoration-none"
                                style={{
                                  backgroundColor: "#f5f3ff",
                                  color: "#6d4aff",
                                  border: "1px solid #ddd6fe",
                                  fontSize: "0.78rem",
                                }}
                              >
                                Create Short URL
                              </Link>
                          )}
                        </td>

                        {/* Created Date */}
                        <td className="small text-secondary text-nowrap">
                          {formatCreatedDate(qr.createdAt)}
                        </td>

                        {/* Actions */}
                        <td className="text-end text-nowrap">
                          <div className="d-inline-flex align-items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/analytics/qr/${encodeURIComponent(
                                    String(qr.id)
                                  )}`
                                )
                              }
                              className="btn btn-sm text-white fw-semibold"
                              style={{
                                backgroundColor: "#6d4aff",
                                borderColor: "#6d4aff",
                              }}
                            >
                              Show Analytics
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteQr(qr.id)}
                              className="btn btn-sm btn-outline-danger"
                            >
                              {isDeleting ? "..." : "Delete"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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
          aria-labelledby="qr-preview-modal-title"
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
                id="qr-preview-modal-title"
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