// src/components/ProfileSidebar.jsx
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { buildAvatarUrl, uploadUserAvatar } from "../services/api";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

export default function ProfileSidebar({
  isOpen,
  onClose,
  user,
  avatarUrl = "",
  displayName,
  displayEmail,
  loggingOut,
  onLogout,
  onUserUpdated,
  renderAvatar,
}) {
  const fileInputRef = useRef(null);
  const [localUser, setLocalUser] = useState(user);
  const [previewUrl, setPreviewUrl] = useState("");
  const [avatarError, setAvatarError] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    setLocalUser(user);
  }, [user]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!isOpen || !localUser) return null;

  const hasAvatar = Boolean(
    previewUrl ||
      avatarUrl ||
      localUser?.hasAvatar ||
      localUser?.avatarUrl ||
      localUser?.avatar
  );

  function handleOpenPicker() {
    setAvatarError("");
    fileInputRef.current?.click();
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setAvatarError("Please select a valid image file.");
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError("Image size must be 2 MB or less.");
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setAvatarError("");
    setPreviewUrl(objectUrl);
    setUploadingAvatar(true);

    try {
      const response = await uploadUserAvatar(file);
      const version = Date.now();
      const serverAvatarUrl = buildAvatarUrl(version);

      const nextUserState = {
        ...localUser,
        ...(response && typeof response === "object" ? response : {}),
        hasAvatar: true,
        avatarUrl: serverAvatarUrl,
      };

      setLocalUser(nextUserState);
      await onUserUpdated?.(nextUserState, version);
      setPreviewUrl("");
    } catch (err) {
      setPreviewUrl("");
      setAvatarError(err?.message || "Failed to update profile picture.");
    } finally {
      setUploadingAvatar(false);
      URL.revokeObjectURL(objectUrl);
    }
  }

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "rgba(0, 0, 0, 0.45)",
          zIndex: 1040,
        }}
      />

      <aside
        className="bg-dark text-light shadow-lg d-flex flex-column justify-content-between p-4"
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          height: "100vh",
          width: "320px",
          maxWidth: "90vw",
          zIndex: 1050,
        }}
      >
        <div>
          <div className="d-flex align-items-center justify-content-between border-bottom border-secondary pb-3 mb-4">
            <h5 className="m-0 fw-semibold">Profile</h5>
            <button
              type="button"
              className="btn-close btn-close-white"
              aria-label="Close profile sidebar"
              onClick={onClose}
            />
          </div>

          <div className="d-flex flex-column align-items-center text-center mb-4">
            <div
              className="profile-sidebar-avatar rounded-circle overflow-hidden d-flex align-items-center justify-content-center"
              style={{
                width: "92px",
                height: "92px",
                fontSize: "2rem",
              }}
            >
              {renderAvatar
                ? renderAvatar(92, "2rem", previewUrl || "")
                : null}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="d-none"
              onChange={handleFileChange}
            />

            <button
              type="button"
              onClick={handleOpenPicker}
              disabled={uploadingAvatar || loggingOut}
              className="btn btn-outline-light btn-sm mt-3 mb-3"
            >
              {uploadingAvatar
                ? "Uploading..."
                : hasAvatar
                ? "Change Photo"
                : "Add Photo"}
            </button>

            {avatarError && (
              <div className="text-danger small mb-2" role="alert">
                {avatarError}
              </div>
            )}

            <div className="fw-bold fs-6 text-break">
              {localUser.user_name || localUser.name || displayName}
            </div>
            {(localUser.email || displayEmail) && (
              <div className="text-secondary small text-break mt-1">
                {localUser.email || displayEmail}
              </div>
            )}
          </div>

          <hr className="border-secondary" />

          <div className="d-grid gap-2 mt-3">
            <Link to="/my-links" onClick={onClose} className="btn btn-primary">
              My URLs
            </Link>
          </div>
        </div>

        <div className="pt-3 border-top border-secondary">
          <button
            type="button"
            onClick={onLogout}
            disabled={loggingOut}
            className="btn btn-outline-danger w-100 btn-sm"
          >
            {loggingOut ? "Logging out..." : "Logout"}
          </button>
        </div>
      </aside>
    </>
  );
}