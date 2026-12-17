
import { useState } from "react";
import Logo from "../../components/Logo";
import "./AuthPage.css";

export default function AuthPage({ signIn, signUp }) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();

    setLoading(true);
    setMessage("");
    setMessageType("");

    try {
      const result = isLogin
        ? await signIn(email, password)
        : await signUp(email, password);

      if (result.error) {
        setMessage(result.error.message);
        setMessageType("error");
        return;
      }

      if (!isLogin) {
        setMessage(
          "Account created successfully. Please check your email if confirmation is required."
        );
        setMessageType("success");
        setPassword("");
      }
    } catch (error) {
      setMessage(error.message || "Something went wrong.");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  function switchMode() {
    setIsLogin((previous) => !previous);
    setMessage("");
    setMessageType("");
    setPassword("");
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand">
          <div className="auth-brand-icon"><Logo size={34} /></div>
          <span>College Schedule</span>
        </div>

        <div className="auth-heading">
          <p className="auth-eyebrow">YOUR CAMPUS COMPANION</p>

          <h1>
            {isLogin ? "Welcome back!" : "Create your account"}
          </h1>

          <p className="auth-description">
            {isLogin
              ? "Sign in to manage your classes and stay organized."
              : "Start organizing your college schedule in one place."}
          </p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label htmlFor="auth-email">Email address</label>

          <input
            id="auth-email"
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />

          <label htmlFor="auth-password">Password</label>

          <input
            id="auth-password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={
              isLogin ? "current-password" : "new-password"
            }
            minLength={6}
            required
          />

          <button
            type="submit"
            className="auth-submit"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : isLogin
                ? "Sign In"
                : "Create Account"}
          </button>
        </form>

        {message && (
          <div
            className={`auth-message ${messageType}`}
            role="status"
          >
            {message}
          </div>
        )}

        <div className="auth-switch">
          <span>
            {isLogin
              ? "Don't have an account?"
              : "Already have an account?"}
          </span>

          <button type="button" onClick={switchMode}>
            {isLogin ? "Create account" : "Sign in"}
          </button>
        </div>

        <p className="auth-footer">
          Plan better. Stay organized. Achieve more.
        </p>
      </section>
    </main>
  );
}
