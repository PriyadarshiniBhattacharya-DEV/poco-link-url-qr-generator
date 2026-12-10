import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { claimGuestURL } from "../services/shortener-api";
import { fetchUserProfile, logoutUser } from "../services/user-api";
import { clearGuestId, ensureGuestId, getValidGuestId } from "../utils/GenerateGuestId";
import { claimGuestQrCodes } from "../services/qr-generator-api";
import { setOnUnauthorized } from "../services/api-request";

const AuthContext = createContext(null);

export function isLoggedInUser(profile) {
  if (!profile || profile.guest === true || profile.isGuest === true) {
    return false;
  }

  const username = profile.user_name ?? profile.name;
  if (!username) return false;

  return String(username).trim().toLowerCase() !== "guest";
}

export function AuthProvider({ children }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [guestId, setGuestId] = useState(() => getValidGuestId() || "");
  const claimingRef = useRef(false);
  const guestIdRef = useRef(guestId);
  guestIdRef.current = guestId;

  const isLoggedIn = isLoggedInUser(profile);

  const handleSessionExpired = useCallback(() => {
    const nextGuestId = ensureGuestId();
    setProfile(null);
    setGuestId(nextGuestId);
    setLoading(false);
  }, []);

  useEffect(() => {
    setOnUnauthorized(handleSessionExpired);
    return () => setOnUnauthorized(null);
  }, [handleSessionExpired]);

  const refreshingRef = useRef(false);

  const refreshAuth = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setLoading(true);
    try {
      const data = await fetchUserProfile();
      setProfile(data ?? null);
    } catch {
      setProfile(null);
    } finally {
      refreshingRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    if (loading) return;

    let cancelled = false;
    let timer = null;

    async function handleAuthenticatedGuestClaim() {
      const pendingGuestId = guestIdRef.current || getValidGuestId();

      if (!pendingGuestId) {
        setGuestId("");
        return;
      }

      if (claimingRef.current) return;
      claimingRef.current = true;

      let claimSucceeded = false;
      try {
        await claimGuestURL(pendingGuestId);
        await claimGuestQrCodes(pendingGuestId);
        claimSucceeded = true;
      } catch (err) {
        console.warn("Failed to claim guest URLs:", err);
      } finally {
        claimingRef.current = false;
      }

      if (cancelled) return;

      if (claimSucceeded) {
        clearGuestId();
        setGuestId("");
      } else {
        // Keep guestId available if claim failed so it can be retried
        setGuestId(pendingGuestId);
      }
    }

    if (isLoggedIn) {
      handleAuthenticatedGuestClaim();
      return () => {
        cancelled = true;
      };
    }

    const activeId = ensureGuestId();
    setGuestId((prev) => (prev === activeId ? prev : activeId));

    try {
      const raw = localStorage.getItem("poco_guest_session");
      const expiresAt = raw ? JSON.parse(raw)?.expiresAt : null;
      if (expiresAt) {
        const remainingMs = Math.max(0, expiresAt - Date.now());
        timer = setTimeout(() => {
          clearGuestId();
          setGuestId(ensureGuestId());
        }, remainingMs);
      }
    } catch {
      // Ignore storage access errors
    }

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [loading, isLoggedIn]);

  const logout = useCallback(async () => {
    try {
      await logoutUser();
    } finally {
      const nextGuestId = ensureGuestId();
      setProfile(null);
      setGuestId(nextGuestId);
    }
  }, []);

  const value = useMemo(
    () => ({
      profile,
      isLoggedIn,
      guestId,
      setGuestId,
      loading,
      refreshAuth,
      setProfile,
      logout,
    }),
    [profile, isLoggedIn, guestId, loading, refreshAuth, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an <AuthProvider>");
  }
  return ctx;
}