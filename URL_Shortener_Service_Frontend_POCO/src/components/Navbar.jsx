import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, NavLink } from "react-router-dom";
import { buildAvatarUrl } from "../services/api";
import { fetchUserProfile } from "../services/user-api";
import { useAuth } from "../context/AuthContext";
import ProfileSidebar from "./ProfileSidebar";

const NAV_LINKS = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/poco-url-shortener", label: "URL-Shortener" },
  { to: "/poco-qr-generator", label: "QR-Generator" },
  { to: "/my-links", label: "My Links" },
];

function getUserInitials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function DefaultProfileIcon({ sizePx = 34 }) {
  return (
    <div
      className="rounded-circle bg-secondary text-light d-flex align-items-center justify-content-center border border-secondary"
      style={{ width: `${sizePx}px`, height: `${sizePx}px` }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(sizePx * 0.58)}
        height={Math.round(sizePx * 0.58)}
        viewBox="0 0 24 24"
        fill="currentColor"
      >
        <path d="M12 12c2.7 0 5-2.3 5-5s-2.3-5-5-5-5 2.3-5 5 2.3 5 5 5zm0 2c-3.3 0-10 1.7-10 5v3h20v-3c0-3.3-6.7-5-10-5z" />
      </svg>
    </div>
  );
}

export default function Navbar() {
  const { isLoggedIn, loading: authLoading, profile, refreshAuth, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [avatarVersion, setAvatarVersion] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (authLoading) {
      return;
    }

    if (!isLoggedIn) {
      setUser(null);
      return;
    }

    if (profile) {
      setUser(profile);
    }

    let active = true;

    fetchUserProfile()
      .then((freshProfile) => {
        if (active && freshProfile) {
          setUser(freshProfile);
        }
      })
      .catch(() => {
        if (active && !profile) {
          setUser(null);
        }
      });

    return () => {
      active = false;
    };
  }, [authLoading, isLoggedIn, profile]);

  useEffect(() => {
    setImgFailed(false);
  }, [user?.hasAvatar, user?.avatarUrl, user?.avatar, avatarVersion]);

  useEffect(() => {
    setDrawerOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  async function handleUserUpdated(updatedUserData, nextVersion = Date.now()) {
    setAvatarVersion(nextVersion);
    setImgFailed(false);

    if (updatedUserData) {
      setUser((prev) => ({
        ...(prev || {}),
        ...updatedUserData,
        hasAvatar: true,
        avatarUrl: buildAvatarUrl(nextVersion),
      }));
    } else {
      setUser((prev) =>
        prev
          ? {
              ...prev,
              hasAvatar: true,
              avatarUrl: buildAvatarUrl(nextVersion),
            }
          : prev
      );
    }

    try {
      await refreshAuth?.();
    } catch {
      // Keep optimistic state if context refresh fails
    }
  }

  async function handleLogout() {
    try {
      setLoggingOut(true);
      await logout();
    } finally {
      setUser(null);
      setAvatarVersion(0);
      setImgFailed(false);
      setDrawerOpen(false);
      setMenuOpen(false);
      setLoggingOut(false);
      navigate("/login", { replace: true });
    }
  }

  const isGuest = !isLoggedIn || !user;
  const displayName = isGuest ? "guest" : user.user_name || user.name || "User";
  const displayEmail = isGuest ? "" : user.email || "";
  const hasAvatarFlag = Boolean(
    !isGuest && (user.hasAvatar || user.avatarUrl || user.avatar)
  );
  const avatarUrl = hasAvatarFlag ? buildAvatarUrl(avatarVersion) : "";
  const showAvatarImg = Boolean(avatarUrl) && !imgFailed;

  const visibleNavLinks = NAV_LINKS.filter(
    (link) => !link.authOnly || (!authLoading && isLoggedIn)
  );

  const renderNavLinkItem = (link, isMobile = false) => (
    <NavLink
      key={link.to}
      to={link.to}
      end={link.end}
      onClick={() => {
        if (isMobile) setMenuOpen(false);
      }}
      className={({ isActive }) =>
        isMobile
          ? `nav-link py-2 px-2 rounded ${
              isActive ? "text-white fw-semibold bg-secondary bg-opacity-25" : "text-white-50"
            }`
          : `nav-link position-relative px-1 pt-1 pb-2 ${
              isActive ? "text-white fw-semibold" : "text-white-50"
            }`
      }
    >
      {({ isActive }) => (
        <>
          <span>{link.label}</span>
          {!isMobile && isActive && (
            <span
              className="position-absolute bottom-0 start-50 translate-middle-x bg-primary rounded-pill"
              style={{ width: "50px", height: "3px" }}
            />
          )}
        </>
      )}
    </NavLink>
  );

  const renderAvatar = (sizePx, fontSizeRem, customSrc = "") => {
    const activeSrc = customSrc || (showAvatarImg ? avatarUrl : "");

    if (activeSrc) {
      return (
        <img
          src={activeSrc}
          alt={displayName}
          onError={() => {
            if (!customSrc) setImgFailed(true);
          }}
          className="rounded-circle border border-secondary"
          style={{
            width: `${sizePx}px`,
            height: `${sizePx}px`,
            objectFit: "cover",
          }}
        />
      );
    }

    if (!isGuest) {
      const initials = getUserInitials(displayName);
      if (initials) {
        return (
          <div
            className="rounded-circle bg-secondary text-white d-flex align-items-center justify-content-center fw-semibold"
            style={{
              width: `${sizePx}px`,
              height: `${sizePx}px`,
              fontSize: fontSizeRem,
            }}
          >
            {initials}
          </div>
        );
      }
    }

    return <DefaultProfileIcon sizePx={sizePx} />;
  };

  return (
    <>
      <nav className="navbar navbar-expand-lg navbar-dark bg-dark px-3">
        <div className="container-fluid d-flex align-items-center justify-content-between">
          {/* Left: Mobile toggle + App brand + Desktop nav links */}
          <div className="d-flex align-items-center gap-2 gap-lg-3">
            <button
              type="button"
              className="navbar-toggler d-lg-none border-0 px-1"
              aria-label="Toggle navigation menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <span className="navbar-toggler-icon" />
            </button>

            <Link className="navbar-brand fw-bold m-0" to="/">
              POCO-LINK
            </Link>

            <div className="d-none d-lg-flex align-items-center gap-3">
              {visibleNavLinks.map((link) => renderNavLinkItem(link, false))}
            </div>
          </div>

          {/* Right: Profile icon + name + auth/logout buttons */}
          <div className="d-flex align-items-center gap-2 gap-sm-3">
            {authLoading ? (
              <span className="text-white-50 small">Checking session...</span>
            ) : (
              <>
                {!isGuest ? (
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    aria-label="Open profile sidebar"
                    className="btn btn-link text-decoration-none text-light p-0 d-flex align-items-center gap-2"
                  >
                    <span
                      className="small fw-medium text-truncate"
                      style={{ maxWidth: "140px" }}
                    >
                      {displayName}
                    </span>
                    {renderAvatar(34, "0.8rem")}
                  </button>
                ) : (
                  <div className="d-flex align-items-center gap-2 text-light">
                    <span
                      className="small fw-medium text-truncate"
                      style={{ maxWidth: "140px" }}
                    >
                      Guest
                    </span>
                    <DefaultProfileIcon sizePx={34} />
                  </div>
                )}

                {isLoggedIn ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="btn btn-outline-light btn-sm"
                  >
                    {loggingOut ? "Logging out..." : "Logout"}
                  </button>
                ) : (
                  <div className="d-flex align-items-center gap-2">
                    <Link className="btn btn-outline-light btn-sm" to="/login">
                      Login
                    </Link>
                    <Link className="btn btn-primary btn-sm" to="/register">
                      Register
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Vertical mobile dropdown menu (nav links only) */}
        {menuOpen && (
          <div className="d-lg-none w-100 mt-2 pt-2 border-top border-secondary">
            <div className="navbar-nav flex-column gap-1">
              {visibleNavLinks.map((link) => renderNavLinkItem(link, true))}
            </div>
          </div>
        )}
      </nav>

      <ProfileSidebar
        isOpen={drawerOpen && !isGuest}
        onClose={() => setDrawerOpen(false)}
        user={!isGuest ? user : null}
        avatarUrl={avatarUrl}
        displayName={displayName}
        displayEmail={displayEmail}
        loggingOut={loggingOut}
        onLogout={handleLogout}
        onUserUpdated={handleUserUpdated}
        renderAvatar={renderAvatar}
      />
    </>
  );
}