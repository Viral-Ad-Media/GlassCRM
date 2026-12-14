import { SignIn } from "./components/SignIn";
import { authClient } from "./auth-client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { defaultSettings, type Snapshot, type SessionProfile } from "./shared";
export function openWorkspace(id: string) {
  const url = new URL("/app", window.location.origin);
  url.searchParams.set("workspace", id);
  window.location.assign(url);
}

export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  version?: string,
): Promise<T> {
  const workspace = new URLSearchParams(window.location.search).get(
    "workspace",
  );
  const headers = new Headers();
  if (workspace) headers.set("x-glasscrm-workspace", workspace);
  if (version) headers.set("x-glasscrm-record-version", version);
  if (data !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch(`/api/${path}`, {
    method,
    credentials: "same-origin",
    headers,
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const result = (await response.json().catch(() => null)) as
    (T & { error?: string }) | null;
  if (!response.ok) {
    if (response.status === 401)
      window.dispatchEvent(new Event("session-expired"));
    throw new Error(
      result?.error ??
        "GlassCRM could not complete the request. Try again shortly.",
    );
  }
  if (result === null)
    throw new Error("GlassCRM returned an unexpected response.");
  return result;
}
type Context = {
  data: Snapshot;
  search: string;
  setSearch: (value: string) => void;
  refresh: () => Promise<void>;
  mutate: (
    path: string,
    method: string,
    value?: unknown,
    version?: string,
  ) => Promise<void>;
  email: string;
  profile: SessionProfile;
  logout: () => Promise<void>;
};
const Workspace = createContext<Context | null>(null);
export const useWorkspace = () => {
  const context = useContext(Workspace);
  if (!context) throw new Error("Workspace provider required");
  return context;
};
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<SessionProfile | null>(null);
  const [checking, setChecking] = useState(true);
  const [data, setData] = useState<Snapshot>({
    leads: [],
    deals: [],
    settings: defaultSettings,
    events: [],
  });
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const changes = useRef(0);
  const refreshId = useRef(0);
  const refresh = useCallback(async () => {
    const revision = changes.current;
    const request = ++refreshId.current;
    const snapshot = await api<Snapshot>("workspace");
    if (changes.current === revision && refreshId.current === request)
      setData(snapshot);
  }, []);
  useEffect(() => {
    let active = true;
    const expired = () => {
      changes.current += 1;
      setSearch("");
      setError("Your session expired. Sign in again to continue.");
      setEmail(null);
      setProfile(null);
      setData({ leads: [], deals: [], settings: defaultSettings, events: [] });
    };
    window.addEventListener("session-expired", expired);
    void (async () => {
      try {
        const session = await authClient.getSession();
        if (session.error)
          throw new Error(session.error.message ?? "Unable to check session");
        if (!session.data) return;
        const [snapshot, identity] = await Promise.all([
          api<Snapshot>("workspace"),
          api<SessionProfile>("session"),
        ]);
        if (active) {
          setData(snapshot);
          setProfile(identity);
          setEmail(session.data.user.email);
        }
      } catch (e) {
        if (active && e instanceof Error && e.message !== "Please sign in")
          setError(e.message);
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
      window.removeEventListener("session-expired", expired);
    };
  }, []);
  useEffect(() => {
    if (!email) return;
    let active = true;
    let checkingSession = false;
    const verify = async () => {
      if (document.hidden || checkingSession) return;
      checkingSession = true;
      try {
        const result = await authClient.getSession({
          query: { disableRefresh: true },
        });
        if (active && !result.error && !result.data)
          window.dispatchEvent(new Event("session-expired"));
      } catch {
        // A temporary outage does not prove the session expired.
      } finally {
        checkingSession = false;
      }
    };
    const timer = window.setInterval(() => void verify(), 60000);
    const onFocus = () => void verify();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [email]);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () =>
      document.documentElement.classList.toggle(
        "dark",
        data.settings.appearance === "dark" ||
          (data.settings.appearance === "system" && media.matches),
      );
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [data.settings.appearance]);
  if (checking)
    return (
      <p role="status" className="p-8">
        Loading workspace…
      </p>
    );
  if (!email || !profile)
    return (
      <SignIn
        initialError={error}
        onSignedIn={async () => {
          const [snapshot, identity] = await Promise.all([
            api<Snapshot>("workspace"),
            api<SessionProfile>("session"),
          ]);
          setData(snapshot);
          setProfile(identity);
          setEmail(identity.email);
          setError("");
        }}
      />
    );
  return (
    <Workspace.Provider
      value={{
        data,
        email,
        profile,
        search,
        setSearch,
        refresh,
        mutate: async (path, method, value, version) => {
          changes.current += 1;
          const snapshot = await api<Snapshot>(path, method, value, version);
          changes.current += 1;
          setData(snapshot);
        },
        logout: async () => {
          const result = await authClient.signOut();
          if (result.error)
            throw new Error(result.error.message ?? "Sign out failed");
          changes.current += 1;
          setEmail(null);
          setProfile(null);
          setError("");
          setSearch("");
          setData({
            leads: [],
            deals: [],
            settings: defaultSettings,
            events: [],
          });
        },
      }}
    >
      {children}
    </Workspace.Provider>
  );
}
