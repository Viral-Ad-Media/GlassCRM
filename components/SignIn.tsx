import { useState } from "react";
import { z } from "zod";
import { authClient } from "../auth-client";

const unavailable =
  "GlassCRM is temporarily unavailable. Please try again shortly.";

export function SignIn({
  initialError,
  onSignedIn,
}: {
  initialError?: string;
  onSignedIn?: () => Promise<void>;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const token = new URLSearchParams(window.location.search).get("token");
  const passwordReset = Boolean(token);
  const heading = passwordReset
    ? "Choose a new password"
    : forgot
      ? "Reset your password"
      : "Sign in to GlassCRM";
  return (
    <main className="login-page min-h-screen grid place-items-center p-4">
      <form
        className="card w-full max-w-md space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const email = String(form.get("email") ?? "").trim();
          const password = String(form.get("password") ?? "");
          setError("");
          setNotice("");
          setBusy(true);
          try {
            const response = token
              ? await authClient.resetPassword({ token, newPassword: password })
              : forgot
                ? await authClient.requestPasswordReset({
                    email,
                    redirectTo: "/login",
                  })
                : await authClient.signIn.email({
                    email,
                    password,
                    rememberMe: form.get("rememberMe") === "on",
                  });
            if (response.error) {
              const { status, code, message } = response.error;
              setError(
                status >= 500 || !status
                  ? unavailable
                  : code === "RESET_PASSWORD_DISABLED"
                    ? "Email recovery is unavailable. Contact your workspace administrator."
                    : (message ?? "The request could not be completed."),
              );
              return;
            }
            if (token) {
              window.history.replaceState(null, "", "/login");
              setShowPassword(false);
              setNotice("Password updated. Sign in with your new password.");
            } else if (forgot) {
              setNotice(
                "If your account exists, you’ll receive a password reset link.",
              );
            } else if (onSignedIn) await onSignedIn();
            else {
              const target = new URL("/app", window.location.origin);
              const workspace = z
                .uuid()
                .safeParse(
                  new URLSearchParams(window.location.search).get("workspace"),
                );
              if (workspace.success)
                target.searchParams.set("workspace", workspace.data);
              window.location.replace(target);
            }
          } catch {
            setError(unavailable);
          } finally {
            setBusy(false);
          }
        }}
      >
        <a className="login-home" href="/">
          ← GlassCRM home
        </a>
        <h1 className="text-2xl font-semibold">{heading}</h1>

        {!passwordReset && (
          <label className="block">
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
        )}
        {!forgot && (
          <div>
            <label className="block" htmlFor="workspace-password">
              {passwordReset ? "New password" : "Password"}
            </label>
            <div className="password-control">
              <input
                id="workspace-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  passwordReset ? "new-password" : "current-password"
                }
                minLength={passwordReset ? 12 : undefined}
                maxLength={1024}
                required
              />
              <button
                type="button"
                className="password-toggle"
                aria-controls="workspace-password"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>
        )}
        {!forgot && !passwordReset && (
          <label className="flex items-center gap-3 min-h-11 cursor-pointer">
            <input type="checkbox" name="rememberMe" /> Remember me
          </label>
        )}
        {(error ?? initialError) && (
          <p role="alert" className="error">
            {error ?? initialError}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        <button disabled={busy} className="btn">
          {busy
            ? "Please wait…"
            : passwordReset
              ? "Set new password"
              : forgot
                ? "Send reset link"
                : "Sign in"}
        </button>
        <div className="flex flex-wrap gap-4 text-sm">
          {passwordReset ? (
            <a className="underline" href="/login">
              Back to sign in
            </a>
          ) : (
            <button
              className="underline"
              type="button"
              disabled={busy}
              onClick={() => {
                setForgot(!forgot);
                setError("");
                setNotice("");
              }}
            >
              {forgot ? "Back to sign in" : "Forgot password?"}
            </button>
          )}
          <a className="underline" href="/join">
            Create workspace
          </a>
          <a className="underline" href="/demo">
            View demo
          </a>
        </div>
      </form>
    </main>
  );
}
