import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { loginUser } from "../services/user-api";

export default function LoginPage() {
  const { isLoggedIn, refreshAuth } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectTo = location.state?.from?.pathname || "/";

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isLoggedIn) {
      navigate(redirectTo, { replace: true });
    }
  }, [isLoggedIn, navigate, redirectTo]);

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const validEmail = (email) => {
    return emailRegex.test(email);
  };
  
  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const email = formData.email.trim();
    const password = formData.password;

    if (!email || !password) {
      setError("Please enter both your email and password.");
      return;
    }
    if (!validEmail(email)) {
      setError("Please provide a valid email.");
      return;
    }
    try {
      setSubmitting(true);
      setError("");

      await loginUser(email, password );
      await refreshAuth();

      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err?.message || "Invalid email or password. Please try again.");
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
                <h1 className="h4 fw-bold mb-1">Welcome back</h1>
                <p className="text-muted small mb-0">
                  Sign in to manage your short links and analytics
                </p>
              </div>

              {error && (
                <div className="alert alert-danger py-2 small" role="alert">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-3">
                  <label htmlFor="login-email" className="form-label small fw-semibold">
                    Email address
                  </label>
                  <input
                    id="login-email"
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

                <div className="mb-4">
                  <label htmlFor="login-password" className="form-label small fw-semibold">
                    Password
                  </label>
                  <div className="input-group">
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      className="form-control"
                      placeholder="Enter your password"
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

                <button
                  type="submit"
                  className="btn btn-dark w-100 fw-semibold"
                  disabled={submitting}
                >
                  {submitting ? "Signing in..." : "Login"}
                </button>
              </form>
              <Link to="/forgot-password" className="small text-decoration-none">
                Forgot password?
              </Link>
              <p className="text-center text-muted small mt-4 mb-0">
                Don&apos;t have an account?{" "}
                <Link to="/register" className="fw-semibold text-decoration-none">
                  Create one
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}