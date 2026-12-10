import { apiRequest } from "./api-request";

export async function getUrlAnalytics(shortCode) {
  const cleanCode = encodeURIComponent(String(shortCode || "").trim());

  if (!cleanCode) {
    throw new Error("Short code is required.");
  }

  return apiRequest(`api/analytics/${cleanCode}`, {
    method: "GET",
  });
}

export async function getQrAnalytics(qrId) {
  if (qrId === null || qrId === undefined || String(qrId).trim() === "") {
    throw new Error("QR ID is required.");
  }

  return apiRequest(`/api/analytics/qr/${encodeURIComponent(String(qrId).trim())}`, {
    method: "GET",
  });
}