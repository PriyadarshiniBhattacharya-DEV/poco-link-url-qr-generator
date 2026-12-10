const GUEST_STORAGE_KEY = "poco_guest_session";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function generateUniqueGuestId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `guest_${crypto.randomUUID()}`;
  }
  return `guest_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeSession(parsed, now = Date.now()) {
  if (!parsed || typeof parsed.id !== "string" || !parsed.id) {
    return null;
  }

  const createdAt =
    typeof parsed.createdAt === "number" && Number.isFinite(parsed.createdAt)
      ? parsed.createdAt
      : typeof parsed.expiresAt === "number" && Number.isFinite(parsed.expiresAt)
        ? parsed.expiresAt - SEVEN_DAYS_MS
        : now;

  const maxExpiresAt =
    typeof parsed.maxExpiresAt === "number" && Number.isFinite(parsed.maxExpiresAt)
      ? Math.min(parsed.maxExpiresAt, createdAt + THIRTY_DAYS_MS)
      : createdAt + THIRTY_DAYS_MS;

  const expiresAt =
    typeof parsed.expiresAt === "number" && Number.isFinite(parsed.expiresAt)
      ? Math.min(parsed.expiresAt, maxExpiresAt)
      : Math.min(now + SEVEN_DAYS_MS, maxExpiresAt);

  return {
    id: parsed.id,
    createdAt,
    expiresAt,
    maxExpiresAt,
  };
}

function writeSession(session) {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getGuestSession() {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return null;

    const session = normalizeSession(JSON.parse(raw));
    if (!session) {
      localStorage.removeItem(GUEST_STORAGE_KEY);
      return null;
    }

    const now = Date.now();
    if (now >= session.expiresAt || now >= session.maxExpiresAt) {
      localStorage.removeItem(GUEST_STORAGE_KEY);
      return null;
    }

    return session;
  } catch {
    localStorage.removeItem(GUEST_STORAGE_KEY);
    return null;
  }
}

export function getValidGuestId() {
  return getGuestSession()?.id ?? null;
}

export function ensureGuestId() {
  const existing = getGuestSession();
  if (existing) return existing.id;

  const now = Date.now();
  const fresh = {
    id: generateUniqueGuestId(),
    createdAt: now,
    expiresAt: now + SEVEN_DAYS_MS,
    maxExpiresAt: now + THIRTY_DAYS_MS,
  };

  writeSession(fresh);
  return fresh.id;
}

export function touchGuestSession() {
  const current = getGuestSession();
  if (!current) {
    return ensureGuestId();
  }

  const now = Date.now();
  const nextExpiresAt = Math.min(now + SEVEN_DAYS_MS, current.maxExpiresAt);

  // Avoid unnecessary writes if already at the 30-day cap
  if (nextExpiresAt > current.expiresAt) {
    const updated = {
      ...current,
      expiresAt: nextExpiresAt,
    };
    writeSession(updated);
  }

  return current.id;
}

export function clearGuestId() {
  try {
    localStorage.removeItem(GUEST_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}