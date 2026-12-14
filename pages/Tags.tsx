import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { leadTagInput, type LeadTag } from "../shared";
import { useWorkspace } from "../workspace";

const pageSize = 25;

function TagMembers({ tag }: { tag: LeadTag }) {
  const { data, mutate } = useWorkspace();
  const [view, setView] = useState<"available" | "assigned">("available");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(new Set<string>());
  const [limit, setLimit] = useState(pageSize);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const hasTag = (tags?: string[]) =>
    tags?.some((name) => name.toLowerCase() === tag.key) ?? false;
  const assigned = data.leads.filter((lead) => hasTag(lead.tags));
  const matching = (
    view === "assigned"
      ? assigned
      : data.leads.filter((lead) => !hasTag(lead.tags))
  ).filter((lead) =>
    `${lead.name} ${lead.company} ${lead.email}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const visible = matching.slice(0, limit);
  const selectedIds = matching
    .filter((lead) => selected.has(lead.id))
    .map((lead) => lead.id);

  return (
    <section
      className="card min-w-0 space-y-4"
      aria-labelledby="tag-members-title"
    >
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div className="min-w-0">
          <h3
            className="text-xl font-semibold break-words"
            id="tag-members-title"
          >
            {tag.name}
          </h3>
          <p className="text-sm">
            {assigned.length} {assigned.length === 1 ? "lead" : "leads"}{" "}
            assigned
          </p>
        </div>
        <Link
          className="btn btn-quiet"
          to={`/leads?${new URLSearchParams({ tag: tag.key })}`}
        >
          View in Leads
        </Link>
      </div>
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Tag membership"
      >
        {(
          [
            ["available", "Add leads"],
            ["assigned", "Assigned leads"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            className={view === id ? "btn" : "btn btn-quiet"}
            disabled={busy}
            onClick={() => {
              setView(id);
              setSelected(new Set());
              setLimit(pageSize);
              setQuery("");
              setNotice("");
              setError("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="block max-w-sm">
        Search leads for this tag
        <input
          type="search"
          placeholder="Name, company, or email"
          value={query}
          disabled={busy}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelected(new Set());
            setLimit(pageSize);
          }}
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {visible.length ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={visible.every((lead) => selected.has(lead.id))}
                disabled={busy}
                onChange={(event) => {
                  const next = new Set(selected);
                  for (const lead of visible) {
                    if (event.target.checked) next.add(lead.id);
                    else next.delete(lead.id);
                  }
                  setSelected(next);
                }}
              />
              Select shown leads
            </label>
            <button
              type="button"
              className="btn"
              disabled={busy || !selectedIds.length || selectedIds.length > 500}
              onClick={async () => {
                setBusy(true);
                setError("");
                setNotice("");
                try {
                  const operation = view === "available" ? "add" : "remove";
                  await mutate("leads/tags", "PUT", {
                    ids: selectedIds,
                    tag: tag.name,
                    operation,
                  });
                  setSelected(new Set());
                  setLimit(pageSize);
                  setQuery("");
                  setView("assigned");
                  setNotice(
                    `${selectedIds.length} ${selectedIds.length === 1 ? "lead" : "leads"} ${operation === "add" ? "added" : "removed"}.`,
                  );
                } catch (error) {
                  setError((error as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {view === "available"
                ? "Add selected leads"
                : "Remove selected leads"}
            </button>
            <span className="text-sm">{selectedIds.length} selected</span>
            {selectedIds.length > 500 && (
              <p className="text-sm">Select up to 500 leads per update.</p>
            )}
          </div>
          <ul className="divide-y divide-line">
            {visible.map((lead) => (
              <li
                className="py-3 flex items-start justify-between gap-2"
                key={lead.id}
              >
                <label className="flex min-w-0 items-start gap-3">
                  <input
                    type="checkbox"
                    aria-label={`Select ${lead.name} (${lead.email})`}
                    checked={selected.has(lead.id)}
                    disabled={busy}
                    onChange={(event) => {
                      const next = new Set(selected);
                      if (event.target.checked) next.add(lead.id);
                      else next.delete(lead.id);
                      setSelected(next);
                    }}
                  />
                  <span className="min-w-0">
                    <span className="block font-medium break-words">
                      {lead.name}
                    </span>
                    <span className="block text-sm break-words">
                      {lead.company} · {lead.email}
                    </span>
                  </span>
                </label>
                <Link
                  to={`/leads/${lead.id}`}
                  className="shrink-0 text-sm underline"
                >
                  Open lead
                </Link>
              </li>
            ))}
          </ul>
          {matching.length > limit && (
            <button
              className="btn btn-quiet"
              onClick={() => setLimit((current) => current + pageSize)}
            >
              Show more leads
            </button>
          )}
        </>
      ) : (
        <p>
          {query
            ? "No leads match this search."
            : view === "assigned"
              ? "No leads assigned to this tag yet."
              : "No unassigned leads are available."}
        </p>
      )}
    </section>
  );
}

export default function Tags() {
  const { data, mutate } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tags = data.tags ?? [];
  const active = tags.find((tag) => tag.key === params.get("tag")) ?? tags[0];
  const counts = new Map<string, number>();
  for (const lead of data.leads) {
    for (const key of new Set(lead.tags?.map((name) => name.toLowerCase())))
      counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-semibold">Tags</h2>
      <div className="grid gap-4 xl:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)] items-start">
        <section className="card space-y-4" aria-labelledby="tag-library-title">
          <h3 id="tag-library-title" className="text-lg font-semibold">
            Tag library
          </h3>
          <form
            className="space-y-2"
            onSubmit={async (event) => {
              event.preventDefault();
              setError("");
              const parsed = leadTagInput.safeParse(name);
              if (!parsed.success) {
                setError(
                  "Enter a tag name of up to 40 characters without commas.",
                );
                return;
              }
              setBusy(true);
              try {
                await mutate("tags", "POST", { name: parsed.data });
                setParams({ tag: parsed.data.toLowerCase() });
                setName("");
              } catch (error) {
                setError((error as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="block">
              Tag name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={40}
                required
                disabled={busy}
              />
            </label>
            <button className="btn" disabled={busy || !name.trim()}>
              {busy ? "Creating…" : "Create tag"}
            </button>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </form>
          {tags.length ? (
            <ul className="divide-y divide-line">
              {tags.map((tag) => (
                <li key={tag.key}>
                  <Link
                    to={`/tags?${new URLSearchParams({ tag: tag.key })}`}
                    aria-current={tag.key === active?.key ? "page" : undefined}
                    className={`flex items-center justify-between gap-2 rounded px-2 py-3 ${tag.key === active?.key ? "bg-subtle font-semibold" : "hover:bg-subtle"}`}
                  >
                    <span className="min-w-0 break-words">{tag.name}</span>
                    <span className="text-sm shrink-0">
                      {counts.get(tag.key) ?? 0}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>No tags yet.</p>
          )}
        </section>
        {active && <TagMembers key={active.key} tag={active} />}
      </div>
    </section>
  );
}
