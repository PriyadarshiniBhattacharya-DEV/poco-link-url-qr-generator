import { apiRequest } from "./api-request";
import { BASE_URL } from "../../config";
// POST /api/auth/register -> { message }
export async function registerUser(userName, email, password) {
  const data = await apiRequest('api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ userName, email, password }),
  });

  return data;
}

// POST /api/auth/login -> { message }
export async function loginUser(email, password) {
  const data = await apiRequest('api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

  return data;
}

// GET /api/auth/profile
export async function fetchUserProfile() {
    const data = await apiRequest('api/auth/profile',{
        method: 'GET',
    })

    return data;
}
export function isGuestUser(profile) {
  if (!profile) return true;
  const username = profile.userName ?? profile.user_name ?? profile.name;
  return !username || String(username).trim().toLowerCase() === "guest";
}

export async function uploadUserAvatar(file) {
  const formData = new FormData();
  formData.append("file", file);

  return apiRequest("api/auth/avatar", {
    method: "POST",
    body: formData,
  });
}
export function buildAvatarUrl(cacheBuster = "") {
  const baseUrl = `${BASE_URL}/api/auth/avatar`;
  return cacheBuster ? `${baseUrl}?v=${cacheBuster}` : baseUrl;
}
// POST /api/auth/logout
export async function logoutUser() {
  const data = await apiRequest('api/auth/logout', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  return data;
}

// POST /api/auth/forgot-password -> { message }
export async function requestPasswordReset(email) {
  return apiRequest("api/auth/forgot-password", {
    method: "POST",
    skipAuthExpiry: true,
    body: JSON.stringify({ email }),
  });
}

// POST /api/auth/reset-password -> { message }
export async function confirmPasswordReset(token, newPassword) {
  return apiRequest("api/auth/reset-password", {
    method: "POST",
    skipAuthExpiry: true,
    body: JSON.stringify({ token, newPassword }),
  });
}