import { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";

export default function AuthPage() {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState("login");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: ""
  });

  const handleChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      if (mode === "login") {
        await login({ email: form.email, password: form.password });
      } else {
        await signup(form);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-layout">
      <div className="hero-panel">
        <p className="eyebrow">Secure Workspace</p>
        <h1>PulseMeet Meetings</h1>
        <p className="hero-copy">
          Professional video conferencing and real-time chat for seamless collaboration.
        </p>
        <div className="hero-stats">
          <article>
            <strong>100%</strong>
            <span>Encrypted</span>
          </article>
          <article>
            <strong>Unlimited</strong>
            <span>Participants</span>
          </article>
          <article>
            <strong>HD</strong>
            <span>Quality</span>
          </article>
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card">
          <div className="auth-tabs">
            <button 
              className={mode === "login" ? "tab-active" : ""} 
              onClick={() => setMode("login")}
            >
              Log In
            </button>
            <button 
              className={mode === "signup" ? "tab-active" : ""} 
              onClick={() => setMode("signup")}
            >
              Sign Up
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === "signup" && (
              <label>
                <span>Full Name</span>
                <input 
                  onChange={(e) => handleChange("name", e.target.value)}
                  placeholder="John Doe"
                  required
                  value={form.name}
                />
              </label>
            )}

            <label>
              <span>Email Address</span>
              <input 
                onChange={(e) => handleChange("email", e.target.value)}
                placeholder="name@example.com"
                required
                type="email"
                value={form.email}
              />
            </label>

            <label>
              <span>Password</span>
              <input 
                onChange={(e) => handleChange("password", e.target.value)}
                placeholder="••••••••"
                required
                type="password"
                value={form.password}
              />
            </label>

            {error && <p className="form-error">{error}</p>}

            <button className="primary-button" disabled={submitting}>
              {submitting ? "Processing..." : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
