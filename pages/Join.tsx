import { useEffect, useState } from "react";
import { authClient } from "../auth-client";
import { api } from "../workspace";

type Configuration = {
  signupEnabled: boolean;
  terms?: string;
  privacy?: string;
};
type Enrollment = Configuration & {
  email: string;
  invited: boolean;
  existing: boolean;
};

export default function Join() {
  const [token, setToken] = useState(() => window.location.hash.slice(1));
  const [config, setConfig] = useState<Configuration>();
  const [enrollment, setEnrollment] = useState<Enrollment>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [login, setLogin] = useState("/login");
  useEffect(() => {
    function updateLink() {
      setToken(window.location.hash.slice(1));
      setConfig(undefined);
      setEnrollment(undefined);
      setNotice("");
      setError("");
    }
    window.addEventListener("hashchange", updateLink);
    return () => window.removeEventListener("hashchange", updateLink);
  }, []);
  useEffect(() => {
    let active = true;
    const load = token
      ? api<Enrollment>("public/join", "POST", { token }).then((value) => {
          if (active) {
            setEnrollment(value);
            setConfig(value);
          }
        })
      : api<Configuration>("public/signup").then((value) => {
          if (active) setConfig(value);
        });
    void load.catch((failure: Error) => {
      if (active) setError(failure.message);
    });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <main className="login-page min-h-screen grid place-items-center p-4">
      <section className="card w-full max-w-lg space-y-4">
        <a className="login-home" href="/">
          ← GlassCRM home
        </a>
        <h1 className="text-2xl font-semibold">
          {enrollment?.invited
            ? "Join your workspace"
            : "Create your GlassCRM workspace"}
        </h1>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {!config && !error && <p role="status">Checking access…</p>}
        {!notice && (enrollment || (!token && config?.signupEnabled)) && (
          <form
            className="space-y-3"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              setError("");
              setBusy(true);
              try {
                if (!enrollment) {
                  await api("public/signup", "POST", {
                    email: form.get("email"),
                  });
                  setNotice(
                    "Check your inbox for a link to verify your email. If you already have an account, sign in.",
                  );
                  return;
                }
                const result = await api<{ workspaceId?: string }>(
                  "public/join",
                  "POST",
                  {
                    token,
                    complete: true,
                    ...(enrollment.existing
                      ? {}
                      : {
                          name: form.get("name"),
                          password: form.get("password"),
                          workspaceName: form.get("workspaceName") || undefined,
                          accepted: form.has("accepted"),
                        }),
                  },
                );
                window.history.replaceState(null, "", "/join");
                const href = result.workspaceId
                  ? `/login?workspace=${result.workspaceId}`
                  : "/login";
                setLogin(href);
                setNotice(
                  enrollment.invited
                    ? "Invitation accepted. Sign in to open the workspace."
                    : "Your email is verified and your workspace is ready. Sign in to continue.",
                );
                if (!enrollment.existing) {
                  const signedIn = await authClient.signIn.email({
                    email: enrollment.email,
                    password: String(form.get("password") ?? ""),
                  });
                  if (!signedIn.error)
                    window.location.replace(
                      result.workspaceId
                        ? `/app?workspace=${result.workspaceId}`
                        : "/app",
                    );
                }
              } catch (failure) {
                setError((failure as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {enrollment ? (
              <>
                <p>
                  Email verified for <strong>{enrollment.email}</strong>.
                </p>
                {!enrollment.existing && (
                  <>
                    <label className="block">
                      Your name
                      <input
                        name="name"
                        autoComplete="name"
                        maxLength={200}
                        required
                      />
                    </label>
                    {!enrollment.invited && (
                      <label className="block">
                        Workspace name
                        <input name="workspaceName" maxLength={200} required />
                      </label>
                    )}
                    <label className="block">
                      Password
                      <input
                        name="password"
                        type="password"
                        autoComplete="new-password"
                        minLength={12}
                        maxLength={1024}
                        required
                      />
                    </label>
                    {config?.terms && config.privacy && (
                      <label className="flex items-start gap-2">
                        <input name="accepted" type="checkbox" required />
                        <span>
                          I agree to the{" "}
                          <a
                            className="underline"
                            href={config.terms}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Terms of Service
                          </a>{" "}
                          and acknowledge the{" "}
                          <a
                            className="underline"
                            href={config.privacy}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Privacy Policy
                          </a>
                          .
                        </span>
                      </label>
                    )}
                  </>
                )}
              </>
            ) : (
              <label className="block">
                Work email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
            )}
            <button className="btn" disabled={busy}>
              {busy
                ? "Please wait…"
                : enrollment?.invited
                  ? "Accept invitation"
                  : enrollment
                    ? "Create workspace"
                    : "Send verification link"}
            </button>
          </form>
        )}
        {!token && config && !config.signupEnabled && (
          <p>
            Public signup is currently closed. Use a workspace invitation or{" "}
            <a href="/contact" className="underline">
              contact GlassCRM
            </a>{" "}
            for access.
          </p>
        )}
        <a href={login} className="underline">
          Sign in
        </a>
      </section>
    </main>
  );
}
