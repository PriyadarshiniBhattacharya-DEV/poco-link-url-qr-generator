import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { registerUser } from "../services/user-api";

export default function RegisterPage() {
  const { isLoggedIn, refreshAuth } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    userName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  
  
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (isLoggedIn) {
      navigate("/", { replace: true });
    }
  }, [isLoggedIn, navigate]);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const validEmail = (email) => {
    return emailRegex.test(email);
  };

  const validPassword = (password) => {
    const hasLetter = /[a-zA-Z]/.test(password);
    const hasDigit = /[0-9]/.test(password);
    const hasSpecial = /[!@#$%^&*()_<>?,.'':{}|<>]/.test(password);
    return (password || "").length >= 8 && hasLetter && hasDigit && hasSpecial;
  };

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();

    const userName = formData.userName.trim();
    const email = formData.email.trim();
    const { password, confirmPassword } = formData;

    if (!userName || !email || !password || !confirmPassword) {
      setError("Please fill in all fields.");
      return;
    }

    if (isLoggedIn) {
      setError("You are already registered and logged in.");
      return;
    }

    if (!validEmail(email)) {
      setError("Please provide a valid email.");
      return;
    }

    if (!validPassword(password)) {
      setError(
        "Password must contain at least 8 characters, at least one digit, and at least one special character."
      );
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccessMessage("");

      await registerUser(
        userName,
        email,
        password);

      // Check if backend logs the user in immediately via cookie; otherwise redirect to login
      await refreshAuth();
      setSuccessMessage("Account created successfully! Redirecting...");
      setTimeout(() => {
        navigate("/login", { replace: true });
      }, 800);
    } catch (err) {
      setError(err?.message || "Registration failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-12 col-sm-10 col-md-7 col-lg-5">
          <div className="card shadow-sm border-0">
            <div className="card-body p-4 p-md-5">
              <div className="text-center mb-4">
                <h1 className="h4 fw-bold mb-1">Create an account</h1>
                <p className="text-muted small mb-0">
                  Start shortening links and tracking analytics with POCO-LINK
                </p>
              </div>

              {error && (
                <div className="alert alert-danger py-2 small" role="alert">
                  {error}
                </div>
              )}

              {successMessage && (
                <div className="alert alert-success py-2 small" role="alert">
                  {successMessage}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-3">
                  <label htmlFor="register-username" className="form-label small fw-semibold">
                    Username
                  </label>
                  <input
                    id="register-username"
                    name="userName"
                    type="text"
                    autoComplete="username"
                    className="form-control"
                    placeholder="Choose a username"
                    value={formData.userName}
                    onChange={handleChange}
                    disabled={submitting}
                    required
                  />
                </div>

                <div className="mb-3">
                  <label htmlFor="register-email" className="form-label small fw-semibold">
                    Email address
                  </label>
                  <input
                    id="register-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    className="form-control"
                    placeholder="you@example.com"
                    value={formData.email}
                    onChange={handleChange}
                    disabled={submitting}
                    required
                  />
                </div>

                <div className="mb-3">
                  <label htmlFor="register-password" className="form-label small fw-semibold">
                    Password
                  </label>
                  <div className="input-group">
                    <input
                      id="register-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      className="form-control"
                      placeholder="Create a password"
                      value={formData.password}
                      onChange={handleChange}
                      disabled={submitting}
                      required
                    />
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setShowPassword((prev) => !prev)}
                      disabled={submitting}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>

                <div className="mb-4">
                  <label
                    htmlFor="register-confirm-password"
                    className="form-label small fw-semibold"
                  >
                    Confirm password
                  </label>
                  <input
                    id="register-confirm-password"
                    name="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    className="form-control"
                    placeholder="Re-enter your password"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    disabled={submitting}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary w-100 fw-semibold"
                  disabled={submitting}
                >
                  {submitting ? "Creating account..." : "Register"}
                </button>
              </form>

              <p className="text-center text-muted small mt-4 mb-0">
                Already have an account?{" "}
                <Link to="/login" className="fw-semibold text-decoration-none">
                  Login
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}