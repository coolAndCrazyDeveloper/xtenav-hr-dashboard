import { useState, type FormEvent } from "react";
import { login } from "../services/auth";
import "../styles/login.css";

interface LoginProps {
  onLoginSuccess: () => Promise<void>;
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = await login(username.trim(), password);

      if (!result.success) {
        setError(result.message || "Invalid username or password.");
        return;
      }

      // The parent validates the new session before showing the dashboard.
      await onLoginSuccess();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to sign in. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <span className="login-brand-icon">X</span>
          <span>XTEN-AV</span>
        </div>

        <div className="login-heading">
          <h1>Welcome back</h1>
          <p>Sign in to access the HR Dashboard.</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="login-field">
            <label htmlFor="login-username">Email address</label>
            <input
              id="login-username"
              type="email"
              value={username}
              onChange={event => setUsername(event.target.value)}
              placeholder="name@xtenav.com"
              autoComplete="username"
              required
              autoFocus
            />
          </div>

          <div className="login-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={event => setPassword(event.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}

          <button
            className="login-submit"
            type="submit"
            disabled={loading}
          >
            {loading ? "Verifying..." : "Sign in"}
          </button>
        </form>

        <p className="login-footer">
          XTEN-AV · HR &amp; Admin
        </p>
      </section>
    </main>
  );
}
