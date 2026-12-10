import { useState } from "react";
import { Link } from "react-router-dom";
import { requestPasswordReset } from "../services/user-api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmittedMessage("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await requestPasswordReset(trimmedEmail);
      setSubmittedMessage(
        res?.message || "If an account exists for that email, a reset link has been sent."
      );
    } catch (err) {
      setError(err?.message || "Unable to send reset link. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container py-5" style={{ maxWidth: "440px" }}>
      <div className="card shadow-sm border-0">
        <div className="card-body p-4">
          <h1 className="h4 mb-1">Forgot password</h1>
          <p className="text-muted small mb-4">
            Enter your account email and we&apos;ll send you a link to reset your password.
          </p>

          {error && (
            <div className="alert alert-danger py-2 small" role="alert">
              {error}
            </div>
          )}

          {submittedMessage ? (
            <>
              <div className="alert alert-success py-2 small" role="status">
                {submittedMessage}
              </div>
              <div className="d-grid mt-3">
                <Link to="/login" className="btn btn-primary">
                  Back to sign in
                </Link>
              </div>
            </>
          ) : (
            <form onSubmit={handleSubmit} noValidate>
              <div className="mb-3">
                <label htmlFor="forgot-email" className="form-label">
                  Email address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  className="form-control"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  disabled={submitting}
                  required
                />
              </div>

              <div className="d-grid gap-2">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={submitting}
                >
                  {submitting ? "Sending link..." : "Send reset link"}
                </button>
                <Link to="/login" className="btn btn-link btn-sm text-decoration-none">
                  Back to sign in
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}