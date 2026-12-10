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

    if ((response.status === 401 || response.status === 403) && !skipAuthExpiry) {
      if (response.status === 401) {
        onUnauthorizedCallback?.();
      }
      const err = new Error(
        response.status === 401 ? "Session expired" : "Access denied"
      );
      err.status = response.status;
      err.isAuthExpired = response.status === 401;
      throw err;
    }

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
      data = await response.text();
    }

    if (!response.ok) {
      const message =
        typeof data === "object" && data !== null && data.message
          ? data.message
          : `Request failed with status ${response.status}`;
      const err = new Error(message);
      err.status = response.status;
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