import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { getUrlAnalytics, getQrAnalytics } from "../services/api";

const CHART_COLORS = [
  "#6d4aff",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#6366f1",
];

function parseDeviceType(userAgent = "") {
  const ua = String(userAgent || "").toLowerCase();
  if (!ua || ua === "unknown") return "Unknown";
  if (/ipad|tablet|playbook|silk/.test(ua) || (/android/.test(ua) && !/mobile/.test(ua))) {
    return "Tablet";
  }
  if (/mobile|iphone|ipod|android|blackberry|opera mini|iemobile|wpdesktop/.test(ua)) {
    return "Mobile";
  }
  return "Desktop";
}

function parseBrowser(userAgent = "") {
  const ua = String(userAgent || "").toLowerCase();
  if (!ua || ua === "unknown") return "Unknown";
  if (/edg\//.test(ua)) return "Edge";
  if (/opr\/|opera/.test(ua)) return "Opera";
  if (/chrome\/|crios/.test(ua)) return "Chrome";
  if (/firefox\/|fxios/.test(ua)) return "Firefox";
  if (/safari\//.test(ua) && !/chrome|crios|android/.test(ua)) return "Safari";
  return "Other";
}

function normalizeReferer(referer = "") {
  const raw = String(referer || "").trim();
  if (!raw || raw.toLowerCase() === "direct / none" || raw.toLowerCase() === "none") {
    return "Direct / None";
  }
  if (raw.toLowerCase() === "qr scan") {
    return "QR Scan";
  }
  try {
    const parsed = new URL(raw);
    return parsed.hostname.replace(/^www\./i, "") || raw;
  } catch {
    return raw.length > 32 ? `${raw.slice(0, 32)}…` : raw;
  }
}

function formatDateKey(clickedAt) {
  if (!clickedAt) return "Unknown";
  const date = new Date(clickedAt);
  if (Number.isNaN(date.getTime())) return String(clickedAt).slice(0, 10);
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function formatTimestamp(clickedAt) {
  if (!clickedAt) return "—";
  const date = new Date(clickedAt);
  if (Number.isNaN(date.getTime())) return String(clickedAt);
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function countBy(items, selector) {
  const map = new Map();
  for (const item of items) {
    const key = selector(item) || "Unknown";
    map.set(key, (map.get(key) || 0) + 1);
  }
  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

export default function AnalyticsPage({ mode }) {
  const params = useParams();
  const navigate = useNavigate();

  const isQrMode = mode === "qr" || (mode !== "url" && params.qrId != null);
  const targetIdentifier = isQrMode ? params.qrId : params.shortCode;

  const [clicks, setClicks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");

  useEffect(() => {
    let ignore = false;

    async function loadAnalytics() {
      if (!targetIdentifier || String(targetIdentifier).trim() === "") {
        setError(
          isQrMode
            ? "Missing QR code ID in route."
            : "Missing short code in route."
        );
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");
        setSourceFilter("ALL");

        const response = isQrMode
          ? await getQrAnalytics(targetIdentifier)
          : await getUrlAnalytics(targetIdentifier);

        const list = Array.isArray(response?.clicks)
          ? response.clicks
          : Array.isArray(response)
            ? response
            : [];

        if (!ignore) {
          setClicks(list);
        }
      } catch (err) {
        if (!ignore) {
          setError(err?.message || "Failed to load analytics.");
          setClicks([]);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadAnalytics();
    return () => {
      ignore = true;
    };
  }, [isQrMode, targetIdentifier]);

  const filteredClicks = useMemo(() => {
    if (sourceFilter === "ALL") return clicks;
    return clicks.filter(
      (c) => String(c?.source || "LINK").toUpperCase() === sourceFilter
    );
  }, [clicks, sourceFilter]);

  const metrics = useMemo(() => {
    const totalEvents = filteredClicks.length;
    const uniqueIps = new Set(
      filteredClicks
        .map((c) => c?.ipAddress)
        .filter((ip) => ip && ip !== "Unknown")
    ).size;

    const qrCount = clicks.filter(
      (c) => String(c?.source || "").toUpperCase() === "QR"
    ).length;
    const linkCount = clicks.length - qrCount;

    const countryCounts = countBy(filteredClicks, (c) => c?.country || "Unknown");
    const topCountry = countryCounts[0]?.name || "—";

    const deviceCounts = countBy(filteredClicks, (c) =>
      parseDeviceType(c?.userAgent)
    );
    const topDevice = deviceCounts[0]?.name || "—";

    const browserCounts = countBy(filteredClicks, (c) =>
      parseBrowser(c?.userAgent)
    );
    const refererCounts = countBy(filteredClicks, (c) =>
      normalizeReferer(c?.referer)
    );

    const timelineMap = new Map();
    for (const ev of filteredClicks) {
      const label = formatDateKey(ev?.clickedAt);
      const current = timelineMap.get(label) || {
        date: label,
        total: 0,
        qr: 0,
        link: 0,
        sortKey: ev?.clickedAt ? new Date(ev.clickedAt).getTime() || 0 : 0,
      };
      current.total += 1;
      if (String(ev?.source || "").toUpperCase() === "QR") {
        current.qr += 1;
      } else {
        current.link += 1;
      }
      timelineMap.set(label, current);
    }

    const timelineData = Array.from(timelineMap.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .map(({ sortKey, ...rest }) => rest);

    const linkedShortCode =
      filteredClicks.find((c) => c?.shortCode)?.shortCode ||
      clicks.find((c) => c?.shortCode)?.shortCode ||
      (!isQrMode ? targetIdentifier : null);

    return {
      totalEvents,
      uniqueIps,
      qrCount,
      linkCount,
      topCountry,
      topDevice,
      countryData: countryCounts.slice(0, 6),
      deviceData: deviceCounts,
      browserData: browserCounts.slice(0, 6),
      refererData: refererCounts.slice(0, 6),
      timelineData,
      linkedShortCode,
    };
  }, [clicks, filteredClicks, isQrMode, targetIdentifier]);

  const sortedRecentEvents = useMemo(() => {
    return [...filteredClicks].sort((a, b) => {
      const ta = a?.clickedAt ? new Date(a.clickedAt).getTime() || 0 : 0;
      const tb = b?.clickedAt ? new Date(b.clickedAt).getTime() || 0 : 0;
      return tb - ta;
    });
  }, [filteredClicks]);

  return (
    <div
      className="min-vh-100 py-5 px-3"
      style={{
        background:
          "linear-gradient(135deg, #f3efff 0%, #f8f7ff 48%, #eef6ff 100%)",
      }}
    >
      <div className="container" style={{ maxWidth: "1120px" }}>
        {/* Header */}
        <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
          <div>
            <div className="d-inline-flex align-items-center gap-2 mb-2">
              <span
                className="badge rounded-pill px-3 py-1 fw-semibold"
                style={{ backgroundColor: "#ede9fe", color: "#6d28d9" }}
              >
                {isQrMode ? "QR Code Analytics" : "Short Link Analytics"}
              </span>
              <span className="small text-secondary fw-medium">
                {isQrMode
                  ? `QR #${targetIdentifier || "—"}`
                  : `Code: ${targetIdentifier || "—"}`}
              </span>
            </div>

            <h1 className="h3 fw-bold text-dark m-0">
              {isQrMode
                ? `Scan & Traffic Insights — QR #${targetIdentifier}`
                : `Click & Traffic Insights — /${targetIdentifier}`}
            </h1>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            {!isQrMode && (
              <div className="btn-group btn-group-sm" role="group" aria-label="Source filter">
                {["ALL", "LINK", "QR"].map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSourceFilter(tab)}
                    className={`btn fw-semibold ${
                      sourceFilter === tab
                        ? "btn-primary"
                        : "btn-white bg-white border text-secondary"
                    }`}
                    style={
                      sourceFilter === tab
                        ? { backgroundColor: "#6d4aff", borderColor: "#6d4aff" }
                        : undefined
                    }
                  >
                    {tab === "ALL" ? "All Traffic" : tab === "LINK" ? "Link Clicks" : "QR Scans"}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => navigate(-1)}
              className="btn btn-sm btn-light border fw-medium"
            >
              ← Back
            </button>
            <Link
              to="/my-links"
              className="btn btn-sm text-white fw-semibold"
              style={{ backgroundColor: "#6d4aff", borderColor: "#6d4aff" }}
            >
              My Links
            </Link>
          </div>
        </div>

        {/* Loading / Error States */}
        {loading ? (
          <div
            className="bg-white p-5 text-center text-secondary"
            style={{ borderRadius: "20px" }}
          >
            Loading analytics data...
          </div>
        ) : error ? (
          <div
            className="bg-white p-4 border"
            style={{ borderRadius: "20px" }}
          >
            <div className="alert alert-danger mb-3" role="alert">
              {error}
            </div>
            <Link to="/my-links" className="btn btn-sm btn-outline-secondary">
              Go to My Links
            </Link>
          </div>
        ) : (
          <>
            {/* KPI Summary Cards */}
            <div className="row g-3 mb-4">
              <div className="col-6 col-lg-3">
                <div
                  className="bg-white p-4 h-100"
                  style={{
                    borderRadius: "18px",
                    boxShadow: "0 10px 28px rgba(91, 70, 200, 0.06)",
                  }}
                >
                  <div className="small text-secondary fw-medium mb-1">
                    {isQrMode ? "Total Scans" : "Total Clicks"}
                  </div>
                  <div className="h3 fw-bold text-dark m-0">
                    {metrics.totalEvents}
                  </div>
                </div>
              </div>

              <div className="col-6 col-lg-3">
                <div
                  className="bg-white p-4 h-100"
                  style={{
                    borderRadius: "18px",
                    boxShadow: "0 10px 28px rgba(91, 70, 200, 0.06)",
                  }}
                >
                  <div className="small text-secondary fw-medium mb-1">
                    Unique IPs
                  </div>
                  <div className="h3 fw-bold text-dark m-0">
                    {metrics.uniqueIps}
                  </div>
                </div>
              </div>

              <div className="col-6 col-lg-3">
                <div
                  className="bg-white p-4 h-100"
                  style={{
                    borderRadius: "18px",
                    boxShadow: "0 10px 28px rgba(91, 70, 200, 0.06)",
                  }}
                >
                  <div className="small text-secondary fw-medium mb-1">
                    Top Country
                  </div>
                  <div className="h5 fw-bold text-dark m-0 text-truncate">
                    {metrics.topCountry}
                  </div>
                </div>
              </div>

              <div className="col-6 col-lg-3">
                <div
                  className="bg-white p-4 h-100"
                  style={{
                    borderRadius: "18px",
                    boxShadow: "0 10px 28px rgba(91, 70, 200, 0.06)",
                  }}
                >
                  <div className="small text-secondary fw-medium mb-1">
                    Top Device
                  </div>
                  <div className="h5 fw-bold text-dark m-0 text-truncate">
                    {metrics.topDevice}
                  </div>
                </div>
              </div>
            </div>

            {metrics.totalEvents === 0 ? (
              <div
                className="bg-white p-5 text-center mb-4"
                style={{
                  borderRadius: "20px",
                  boxShadow: "0 10px 28px rgba(91, 70, 200, 0.06)",
                }}
              >
                <h2 className="h6 fw-bold text-dark mb-1">
                  No Analytics Events Recorded Yet
                </h2>
                <p className="text-secondary small mb-0">
                  Once your {isQrMode ? "QR code is scanned" : "short link is clicked"},
                  charts and event logs will appear here automatically.
                </p>
              </div>
            ) : (
              <>
                {/* Activity Over Time + Device Split */}
                <div className="row g-4 mb-4">
                  <div className="col-lg-8">
                    <div
                      className="bg-white p-4 h-100"
                      style={{
                        borderRadius: "20px",
                        boxShadow: "0 12px 30px rgba(91, 70, 200, 0.06)",
                      }}
                    >
                      <div className="d-flex align-items-center justify-content-between mb-3">
                        <h2 className="h6 fw-bold text-dark m-0">
                          Activity Over Time
                        </h2>
                        <span className="small text-secondary">
                          {metrics.timelineData.length} day(s)
                        </span>
                      </div>

                      <div style={{ width: "100%", height: "280px" }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={metrics.timelineData}>
                            <defs>
                              <linearGradient id="pocoAreaFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#6d4aff" stopOpacity={0.32} />
                                <stop offset="95%" stopColor="#6d4aff" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" />
                            <XAxis dataKey="date" tick={{ fontSize: 12, fill: "#64748b" }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                            <Tooltip />
                            <Area
                              type="monotone"
                              dataKey="total"
                              name={isQrMode ? "Scans" : "Clicks"}
                              stroke="#6d4aff"
                              strokeWidth={2.5}
                              fill="url(#pocoAreaFill)"
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  <div className="col-lg-4">
                    <div
                      className="bg-white p-4 h-100"
                      style={{
                        borderRadius: "20px",
                        boxShadow: "0 12px 30px rgba(91, 70, 200, 0.06)",
                      }}
                    >
                      <h2 className="h6 fw-bold text-dark mb-3">
                        Device Breakdown
                      </h2>

                      <div style={{ width: "100%", height: "210px" }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={metrics.deviceData}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              innerRadius={48}
                              outerRadius={76}
                              paddingAngle={3}
                            >
                              {metrics.deviceData.map((entry, idx) => (
                                <Cell
                                  key={entry.name}
                                  fill={CHART_COLORS[idx % CHART_COLORS.length]}
                                />
                              ))}
                            </Pie>
                            <Tooltip />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="d-grid gap-1 mt-2">
                        {metrics.deviceData.map((item, idx) => (
                          <div
                            key={item.name}
                            className="d-flex align-items-center justify-content-between small"
                          >
                            <span className="d-inline-flex align-items-center gap-2 text-dark">
                              <span
                                className="rounded-circle d-inline-block"
                                style={{
                                  width: "9px",
                                  height: "9px",
                                  backgroundColor:
                                    CHART_COLORS[idx % CHART_COLORS.length],
                                }}
                              />
                              {item.name}
                            </span>
                            <span className="fw-semibold text-secondary">
                              {item.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Countries + Referrers */}
                <div className="row g-4 mb-4">
                  <div className="col-lg-6">
                    <div
                      className="bg-white p-4 h-100"
                      style={{
                        borderRadius: "20px",
                        boxShadow: "0 12px 30px rgba(91, 70, 200, 0.06)",
                      }}
                    >
                      <h2 className="h6 fw-bold text-dark mb-3">
                        Top Countries
                      </h2>
                      <div style={{ width: "100%", height: "240px" }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={metrics.countryData} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" />
                            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                            <YAxis
                              type="category"
                              dataKey="name"
                              width={110}
                              tick={{ fontSize: 12, fill: "#334155" }}
                            />
                            <Tooltip />
                            <Bar dataKey="value" name="Events" fill="#0ea5e9" radius={[0, 6, 6, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  <div className="col-lg-6">
                    <div
                      className="bg-white p-4 h-100"
                      style={{
                        borderRadius: "20px",
                        boxShadow: "0 12px 30px rgba(91, 70, 200, 0.06)",
                      }}
                    >
                      <h2 className="h6 fw-bold text-dark mb-3">
                        Top Referrers &amp; Browsers
                      </h2>
                      <div style={{ width: "100%", height: "240px" }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={metrics.refererData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" />
                            <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} />
                            <Tooltip />
                            <Bar dataKey="value" name="Events" fill="#10b981" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Recent Events Table */}
                <div
                  className="bg-white p-4"
                  style={{
                    borderRadius: "20px",
                    boxShadow: "0 12px 30px rgba(91, 70, 200, 0.06)",
                  }}
                >
                  <div className="d-flex align-items-center justify-content-between mb-3">
                    <h2 className="h6 fw-bold text-dark m-0">
                      Recent Events ({sortedRecentEvents.length})
                    </h2>
                    {metrics.linkedShortCode && (
                      <span className="small text-secondary">
                        Short Code: <strong>{metrics.linkedShortCode}</strong>
                      </span>
                    )}
                  </div>

                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0 small">
                      <thead className="table-light text-secondary text-uppercase">
                        <tr>
                          <th scope="col">Time</th>
                          <th scope="col">Source</th>
                          <th scope="col">Country</th>
                          <th scope="col">Device / Browser</th>
                          <th scope="col">Referer</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedRecentEvents.map((ev, index) => (
                          <tr key={ev?.id || `${ev?.clickedAt || "ev"}_${index}`}>
                            <td className="text-nowrap text-dark fw-medium">
                              {formatTimestamp(ev?.clickedAt)}
                            </td>
                            <td>
                              <span
                                className="badge rounded-pill"
                                style={{
                                  backgroundColor:
                                    String(ev?.source || "").toUpperCase() === "QR"
                                      ? "#e0f2fe"
                                      : "#ede9fe",
                                  color:
                                    String(ev?.source || "").toUpperCase() === "QR"
                                      ? "#0369a1"
                                      : "#6d28d9",
                                }}
                              >
                                {ev?.source || "LINK"}
                              </span>
                            </td>
                            <td className="text-dark">{ev?.country || "Unknown"}</td>
                            <td className="text-secondary">
                              {parseDeviceType(ev?.userAgent)} · {parseBrowser(ev?.userAgent)}
                            </td>
                            <td
                              className="text-secondary text-truncate"
                              style={{ maxWidth: "240px" }}
                              title={ev?.referer || ""}
                            >
                              {normalizeReferer(ev?.referer)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}