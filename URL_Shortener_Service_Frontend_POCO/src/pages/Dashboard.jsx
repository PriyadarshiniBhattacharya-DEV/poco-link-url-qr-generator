import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { shortenURL } from "../services/api";
import { ensureGuestId } from "../utils/GenerateGuestId";

const WHY_CHOOSE_FEATURES = [
  {
    title: "Instant Short Links",
    badge: "Fast",
    icon: "⚡",
    cardBg: "linear-gradient(145deg, #f3e8ff 0%, #ede9fe 100%)",
    borderColor: "#ddd6fe",
    badgeBg: "#e9d5ff",
    badgeColor: "#6b21a8",
    description:
      "Turn long, cluttered URLs into clean, shareable POCO-LINK addresses in milliseconds with Redis-backed redirection.",
  },
  {
    title: "Real-Time Click Analytics",
    badge: "Insights",
    icon: "📊",
    cardBg: "linear-gradient(145deg, #e0f2fe 0%, #e0e7ff 100%)",
    borderColor: "#bae6fd",
    badgeBg: "#bae6fd",
    badgeColor: "#075985",
    description:
      "Track total clicks, referrers, and traffic trends in real time so you know how every link performs.",
  },
  {
    title: "Built-In QR Codes",
    badge: "Shareable",
    icon: "📱",
    cardBg: "linear-gradient(145deg, #dcfce7 0%, #d1fae5 100%)",
    borderColor: "#bbf7d0",
    badgeBg: "#bbf7d0",
    badgeColor: "#166534",
    description:
      "Generate scannable QR codes for any shortened link to bridge print, posters, and mobile audiences effortlessly.",
  },
  {
    title: "Guest-to-Account Sync",
    badge: "Seamless",
    icon: "✨",
    cardBg: "linear-gradient(145deg, #ffedd5 0%, #fce7f3 100%)",
    borderColor: "#fed7aa",
    badgeBg: "#fbcfe8",
    badgeColor: "#9d174d",
    description:
      "Shorten links immediately as a guest, then register or log in anytime to claim and manage your links in one dashboard.",
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: "1",
    text: "Paste your long destination URL (including https://) into the input bar above.",
    pillBg: "#ede9fe",
    pillColor: "#5b21b6",
  },
  {
    step: "2",
    text: "Click Shorten URL to generate a compact, pastel-clean POCO-LINK address.",
    pillBg: "#dbeafe",
    pillColor: "#1e40af",
  },
  {
    step: "3",
    text: "Hit Copy to grab the link for sharing, or Open Link to test the redirect right away.",
    pillBg: "#d1fae5",
    pillColor: "#065f46",
  },
];

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export default function DashboardPage() {
  const { isLoggedIn, loading: authLoading, profile, guestId, setGuestId } = useAuth();

  const [originalUrl, setOriginalUrl] = useState("");
  const [shortUrl, setShortUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const displayName = isLoggedIn
    ? profile?.user_name || profile?.name || "User"
    : null;

  async function handleShorten(e) {
    e.preventDefault();
    if (authLoading) return;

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
      setLoading(true);
      setError("");
      setCopied(false);

      let activeGuestToken = null;
      if (!isLoggedIn) {
        activeGuestToken = guestId || ensureGuestId();
        if (activeGuestToken && activeGuestToken !== guestId && typeof setGuestId === "function") {
          setGuestId(activeGuestToken);
        }
      }

      const response = await shortenURL(trimmed, activeGuestToken);

      const generated = response?.shortUrl || response?.short_url;

      if (!generated) {
        throw new Error("Short URL was not returned by the server.");
      }

      setShortUrl(generated);
    } catch (err) {
      setError(err?.message || "Failed to shorten URL. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!shortUrl) return;
    try {
      await navigator.clipboard.writeText(shortUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy automatically. Please copy the link manually.");
    }
  }

  function handleRedirect() {
    if (!shortUrl) return;
    window.open(shortUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div
      className="py-5"
      style={{
        background:
          "radial-gradient(circle at 12% 10%, #f5f3ff 0%, transparent 42%), radial-gradient(circle at 88% 18%, #e0f2fe 0%, transparent 40%), radial-gradient(circle at 50% 95%, #fdf2f8 0%, #f8fafc 65%)",
        minHeight: "calc(100vh - 112px)",
      }}
    >
      <div className="container">
        {/* Hero & Shortener Section */}
        <div className="row justify-content-center mb-5">
          <div className="col-12 col-lg-9">
            <div className="text-center mb-4">
              <span
                className="badge rounded-pill mb-3 px-3 py-2 fw-semibold"
                style={{
                  backgroundColor: "#ede9fe",
                  color: "#5b21b6",
                  border: "1px solid #ddd6fe",
                  fontSize: "0.82rem",
                  visibility: authLoading ? "hidden" : "visible",
                }}
              >
                {isLoggedIn
                  ? `Welcome back, ${displayName} ✨`
                  : "✨ Fast & Reliable URL Shortener"}
              </span>

              <h1
                className="display-6 fw-bold mb-2"
                style={{ color: "#1e1b4b", letterSpacing: "-0.02em" }}
              >
                Shorten Your Links with{" "}
                <span
                  style={{
                    background: "linear-gradient(90deg, #7c3aed, #2563eb, #db2777)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                  }}
                >
                  POCO-LINK
                </span>
              </h1>
              <p className="text-muted mb-0 mx-auto" style={{ maxWidth: "580px" }}>
                Paste any long URL below to create a neat short link, copy it in
                one click, or test the redirect right away.
              </p>
            </div>

            {/* Main Shortener Card */}
            <div
              className="card border-0"
              style={{
                borderRadius: "1.25rem",
                backgroundColor: "rgba(255, 255, 255, 0.9)",
                backdropFilter: "blur(8px)",
                boxShadow: "0 14px 36px rgba(124, 58, 237, 0.08)",
                border: "1px solid #ede9fe",
              }}
            >
              <div className="card-body p-4 p-md-5">
                {error && (
                  <div
                    className="alert py-2 small rounded-3 border-0"
                    role="alert"
                    style={{ backgroundColor: "#ffe4e6", color: "#9f1239" }}
                  >
                    {error}
                  </div>
                )}

                {/* Original URL Input Bar */}
                <form onSubmit={handleShorten} noValidate>
                  <label
                    htmlFor="original-url-input"
                    className="form-label fw-semibold small"
                    style={{ color: "#4c1d95" }}
                  >
                    Paste Original URL
                  </label>
                  <div className="input-group input-group-lg mb-3">
                    <input
                      id="original-url-input"
                      type="url"
                      className="form-control"
                      placeholder="https://example.com/very/long/url/to-shorten"
                      value={originalUrl}
                      onChange={(e) => {
                        setOriginalUrl(e.target.value);
                        if (error) setError("");
                      }}
                      disabled={loading}
                      style={{
                        backgroundColor: "#faf5ff",
                        borderColor: "#ddd6fe",
                        borderTopLeftRadius: "0.85rem",
                        borderBottomLeftRadius: "0.85rem",
                        fontSize: "0.98rem",
                      }}
                      required
                    />
                    <button
                      type="submit"
                      className="btn px-4 fw-semibold text-white"
                      disabled={loading || authLoading}
                      style={{
                        background: "linear-gradient(135deg, #8b5cf6 0%, #6366f1 100%)",
                        borderColor: "#7c3aed",
                        borderTopRightRadius: "0.85rem",
                        borderBottomRightRadius: "0.85rem",
                      }}
                    >
                      {loading ? "Shortening..." : "Shorten URL"}
                    </button>
                  </div>
                </form>

                {/* Result Link Bar + Copy & Redirect Buttons */}
                <div
                  className="mt-4 pt-3"
                  style={{ borderTop: "1px dashed #e9d5ff" }}
                >
                  <label
                    htmlFor="short-url-result"
                    className="form-label fw-semibold small"
                    style={{ color: "#0369a1" }}
                  >
                    Your Shortened Link
                  </label>
                  <div className="input-group">
                    <input
                      id="short-url-result"
                      type="text"
                      className="form-control fw-medium"
                      placeholder="Your shortened POCO-LINK will appear here..."
                      value={shortUrl}
                      readOnly
                      style={{
                        backgroundColor: "#f0f9ff",
                        borderColor: "#bae6fd",
                        color: "#0c4a6e",
                        borderTopLeftRadius: "0.75rem",
                        borderBottomLeftRadius: "0.75rem",
                      }}
                    />
                    <button
                      type="button"
                      className="btn fw-semibold"
                      onClick={handleCopy}
                      disabled={!shortUrl}
                      style={{
                        backgroundColor: copied ? "#bbf7d0" : "#e0f2fe",
                        borderColor: copied ? "#86efac" : "#bae6fd",
                        color: copied ? "#166534" : "#075985",
                      }}
                    >
                      {copied ? "Copied! ✓" : "Copy"}
                    </button>
                    <button
                      type="button"
                      className="btn fw-semibold"
                      onClick={handleRedirect}
                      disabled={!shortUrl}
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
                  </div>

                  <ul
                    className="mt-3 mb-2 ps-3"
                    style={{
                      visibility: authLoading || isLoggedIn ? "hidden" : "visible",
                    }}
                  >
                    <li
                      className="fw-medium"
                      style={{ color: "#4c1d95", fontSize: "0.75rem", lineHeight: 1.4 }}
                    >
                      Disclaimer: Guest links remain active for 30 days. Register or login within 7 days to claim this link permanently and unlock analytics.
                    </li>
                  </ul>
                </div>

                {/* Quick Instructions */}
                <div
                  className="rounded-4 p-3 p-md-4 mt-4"
                  style={{
                    background: "linear-gradient(135deg, #f8fafc 0%, #f5f3ff 100%)",
                    border: "1px solid #ede9fe",
                  }}
                >
                  <h2
                    className="h6 fw-bold mb-3"
                    style={{ color: "#312e81" }}
                  >
                    How to use POCO-LINK
                  </h2>
                  <div className="d-flex flex-column gap-2">
                    {HOW_IT_WORKS_STEPS.map((item) => (
                      <div
                        key={item.step}
                        className="d-flex align-items-start gap-2 small text-muted"
                      >
                        <span
                          className="rounded-circle d-inline-flex align-items-center justify-content-center fw-bold flex-shrink-0"
                          style={{
                            width: "22px",
                            height: "22px",
                            fontSize: "0.75rem",
                            backgroundColor: item.pillBg,
                            color: item.pillColor,
                          }}
                        >
                          {item.step}
                        </span>
                        <span>{item.text}</span>
                      </div>
                    ))}
                  </div>

                  <p
                    className="small text-muted mt-3 mb-0 pt-2 border-top"
                    style={{
                      visibility: authLoading || isLoggedIn ? "hidden" : "visible",
                    }}
                  >
                    Want to save your links and view click analytics?{" "}
                    <Link
                      to="/register"
                      className="fw-semibold text-decoration-none"
                      style={{ color: "#7c3aed" }}
                    >
                      Register
                    </Link>{" "}
                    or{" "}
                    <Link
                      to="/login"
                      className="fw-semibold text-decoration-none"
                      style={{ color: "#2563eb" }}
                    >
                      Login
                    </Link>
                    .
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Why Choose POCO-LINK (4 Pastel Feature Cards) */}
        <section className="pt-2">
          <div className="text-center mb-4">
            <h2 className="h4 fw-bold mb-1" style={{ color: "#1e1b4b" }}>
              Why Choose POCO-LINK?
            </h2>
            <p className="text-muted small mb-0">
              Everything you need to shorten, share, and track links effortlessly
            </p>
          </div>

          <div className="row g-4">
            {WHY_CHOOSE_FEATURES.map((feature) => (
              <div key={feature.title} className="col-12 col-sm-6 col-lg-3">
                <div
                  className="card h-100 pastel-feature-card"
                  style={{
                    borderRadius: "1.15rem",
                    background: feature.cardBg,
                    border: `1px solid ${feature.borderColor}`,
                    boxShadow: "0 8px 20px rgba(15, 23, 42, 0.04)",
                    transition: "transform 0.2s ease, box-shadow 0.2s ease",
                  }}
                >
                  <div className="card-body p-4 d-flex flex-column">
                    <div className="d-flex align-items-center justify-content-between mb-3">
                      <span
                        className="rounded-3 d-inline-flex align-items-center justify-content-center"
                        style={{
                          width: "38px",
                          height: "38px",
                          backgroundColor: "rgba(255,255,255,0.75)",
                          fontSize: "1.15rem",
                        }}
                      >
                        {feature.icon}
                      </span>
                      <span
                        className="badge rounded-pill px-2 py-1 fw-semibold"
                        style={{
                          backgroundColor: feature.badgeBg,
                          color: feature.badgeColor,
                        }}
                      >
                        {feature.badge}
                      </span>
                    </div>
                    <h3
                      className="h6 fw-bold mb-2"
                      style={{ color: "#1e293b" }}
                    >
                      {feature.title}
                    </h3>
                    <p
                      className="small mb-0 flex-grow-1"
                      style={{ color: "#475569", lineHeight: 1.55 }}
                    >
                      {feature.description}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}