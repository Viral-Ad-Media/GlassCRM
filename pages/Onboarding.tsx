import { useState } from "react";
import { Link } from "react-router-dom";
import { useWorkspace } from "../workspace";

export function Onboarding() {
  const { data, mutate } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (data.settings.onboarded && data.leads.length) return null;
  return (
    <section className="card space-y-4" aria-labelledby="onboarding-title">
      <h3 id="onboarding-title" className="text-lg font-semibold">
        Set up your workspace
      </h3>
      {!data.settings.onboarded && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const name = String(
              new FormData(event.currentTarget).get("name"),
            ).trim();
            if (!name) {
              setError("Enter a workspace name.");
              return;
            }
            setBusy(true);
            setError("");
            try {
              await mutate("settings", "PUT", {
                ...data.settings,
                workspaceName: name,
                onboarded: true,
              });
            } catch (error) {
              setError((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Workspace name
            <input
              name="name"
              defaultValue={data.settings.workspaceName}
              maxLength={200}
              required
            />
          </label>
          <button className="btn" disabled={busy}>
            Save workspace name
          </button>
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Link className="btn btn-quiet" to="/leads?new=1">
          Add a lead
        </Link>
        <Link className="btn btn-quiet" to="/leads/import">
          Import a CSV
        </Link>
        <a
          className="btn btn-quiet"
          href="/demo"
          target="_blank"
          rel="noreferrer"
        >
          Explore sample data
        </a>
      </div>
    </section>
  );
}
