import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bell, RefreshCw } from "lucide-react";
import { useWorkspace } from "../workspace";
import { ActivityList } from "./Activities";

const filters = [
  ["all", "All activity"],
  ["qualification", "Pre-call answers"],
  ["email", "Emails"],
  ["meeting", "Meetings"],
  ["task", "Follow-ups"],
  ["workspace", "Workspace changes"],
] as const;
const pageSize = 25;

export default function Notifications() {
  const { data, profile, refresh } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const filter =
    filters.find(([id]) => id === params.get("type"))?.[0] ?? "all";
  const [limit, setLimit] = useState(pageSize);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const update = () => {
      if (document.hidden) return;
      void refresh()
        .then(() => {
          if (active) setError("");
        })
        .catch(() => {
          if (active) setError("Could not refresh activity. Try again.");
        });
    };
    update();
    window.addEventListener("focus", update);
    const timer = window.setInterval(update, 30000);
    return () => {
      active = false;
      window.removeEventListener("focus", update);
      window.clearInterval(timer);
    };
  }, [refresh]);

  const namesById = new Map(
    profile.members?.map((member) => [member.id, member.name]),
  );
  const query = search.trim().toLowerCase();
  const leads = new Map(data.leads.map((lead) => [lead.id, lead]));
  const deals = new Map(data.deals.map((deal) => [deal.id, deal]));
  const activities = (data.activities ?? []).filter((activity) => {
    if (!query) return true;
    const deal = activity.dealId ? deals.get(activity.dealId) : undefined;
    const leadId = activity.leadId ?? deal?.leadId;
    const lead = leadId ? leads.get(leadId) : undefined;
    return [lead?.name, lead?.company, lead?.email, deal?.title].some((field) =>
      field?.toLowerCase().includes(query),
    );
  });
  const totals = {
    all: activities.length,
    qualification: 0,
    email: 0,
    meeting: 0,
    task: 0,
    workspace: data.events.length,
  };
  for (const { kind } of activities) {
    if (
      kind === "qualification" ||
      kind === "email" ||
      kind === "meeting" ||
      kind === "task"
    )
      totals[kind] += 1;
  }
  const visible =
    filter === "all"
      ? activities
      : activities.filter((activity) => activity.kind === filter);
  const resultCount =
    filter === "workspace" ? data.events.length : visible.length;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-subtle p-3">
            <Bell size={23} aria-hidden="true" />
          </span>
          <h2 className="text-3xl font-semibold">Notifications</h2>
        </div>
        <button
          type="button"
          className="btn btn-quiet gap-2"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              await refresh();
            } catch {
              setError("Could not refresh activity. Try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <RefreshCw size={16} aria-hidden="true" />
          {busy ? "Refreshing…" : "Refresh activity"}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Notification filters"
      >
        {filters.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            className={filter === id ? "btn" : "btn btn-quiet"}
            onClick={() => {
              setParams(id === "all" ? {} : { type: id }, { replace: true });
              setLimit(pageSize);
            }}
          >
            {label}{" "}
            <span className="ml-2 tabular-nums opacity-75">{totals[id]}</span>
          </button>
        ))}
      </div>
      {filter !== "workspace" && (
        <label className="block max-w-md">
          Search notifications by lead
          <input
            type="search"
            placeholder="Name, company, or email"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setLimit(pageSize);
            }}
          />
        </label>
      )}
      <section className="card" aria-labelledby="notification-feed-title">
        <h3 id="notification-feed-title" className="text-lg font-semibold">
          {filter === "all"
            ? "Recent activity"
            : filters.find(([id]) => id === filter)?.[1]}
        </h3>
        {filter === "workspace" ? (
          data.events.length ? (
            <ul className="divide-y divide-line">
              {data.events.slice(0, limit).map((event) => (
                <li className="py-3 break-words" key={event.id}>
                  <p>{event.action}</p>
                  {event.actorId && (
                    <p className="text-sm">
                      By {namesById.get(event.actorId) ?? "Former teammate"}
                    </p>
                  )}
                  <time
                    className="text-sm opacity-80"
                    dateTime={event.timestamp}
                  >
                    {new Date(event.timestamp).toLocaleString()}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3">No workspace changes yet.</p>
          )
        ) : query && !visible.length ? (
          <p className="mt-3" role="status">
            No notifications match this search.
          </p>
        ) : filter === "qualification" && !visible.length ? (
          <p className="mt-3">
            No pre-call answers yet. They appear here when a prospect saves the
            questionnaire.
          </p>
        ) : (
          <ActivityList
            activities={visible.slice(0, limit)}
            links
            showContact
          />
        )}
        {resultCount > limit && (
          <button
            className="btn btn-quiet mt-3"
            onClick={() => setLimit((current) => current + pageSize)}
          >
            Show older activity
          </button>
        )}
      </section>
    </section>
  );
}
