// services/api-request.js
import { BASE_URL } from "../../config";

let onUnauthorizedCallback = null;

export function setOnUnauthorized(handler) {
  onUnauthorizedCallback = handler;
}

export function buildApiUrl(path = "") {
  const cleanBase = String(BASE_URL || "").replace(/\/+$/, "");
  const cleanPath = String(path || "").replace(/^\/+/, "");
  return `${cleanBase}/${cleanPath}`;
}

function extractBackendMessage(data, status) {
  if (typeof data === "object" && data !== null && typeof data.message === "string" && data.message.trim()) {
    return data.message.trim();
  }
  if (typeof data === "string" && data.trim()) {
    return data.trim();
  }
  return `Request failed with status ${status}`;
}

export async function apiRequest(path, options = {}) {
  const {
    headers: customHeaders,
    skipAuthExpiry = false,
    timeoutMs = 30000,
    signal: externalSignal,
    ...fetchOptions
  } = options;

  const isFormData = fetchOptions.body instanceof FormData;
  const headers = {
    ...(!isFormData && fetchOptions.body ? { "Content-Type": "application/json" } : {}),
    ...(customHeaders || {}),
  };

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort(externalSignal.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  try {
    const response = await fetch(buildApiUrl(path), {
      ...fetchOptions,
      headers,
      credentials: "include",
      signal: controller.signal,
    });

    const contentType = response.headers.get("content-type") || "";
    let data = null;
    if (contentType.includes("application/json")) {
      const rawText = await response.text();
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = rawText;
        }
      }
    } else {
      const text = await response.text();
      data = text || null;
    }

    if (!response.ok) {
      const message = extractBackendMessage(data, response.status);
      const isAuthError = response.status === 401 || response.status === 403;

      if (isAuthError && !skipAuthExpiry) {
        if (response.status === 401) {
          onUnauthorizedCallback?.();
        }
      }

      const err = new Error(message);
      err.status = response.status;
      err.data = data;
      err.isAuthExpired = response.status === 401 && !skipAuthExpiry;
      throw err;
    }

    return data;
  } catch (err) {
    if (err?.name === "AbortError") {
      const abortErr = new Error(
        timedOut ? "Request timed out" : "Request was canceled"
      );
      abortErr.isTimeout = timedOut;
      abortErr.isAborted = true;
      throw abortErr;
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}