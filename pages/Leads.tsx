import {
  AssignmentFilter,
  matchesAssignment,
} from "../components/AssignmentFilter";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useWorkspace } from "../workspace";
import { LeadAttribution, LeadTags } from "../components/LeadAttribution";
import { Editor } from "../components/Editor";
import {
  currency,
  leadCampaign,
  leadInquiryCampaign,
  leadOrigin,
  leadOrigins,
  leadOriginLabels,
  leadTagInput,
  type Lead,
} from "../shared";
export function csvCell(value: string | number) {
  const text = String(value);
  return `"${(/^[\s]*[=+\-@\t\r]/.test(text) ? "'" + text : text).replaceAll('"', '""')}"`;
}
export default function Leads() {
  const { data, search, mutate, profile } = useWorkspace();
  const [status, setStatus] = useState("All");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<Lead | "new" | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const requestedSource = params.get("source") ?? "";
  const source = Object.hasOwn(leadOriginLabels, requestedSource)
    ? requestedSource
    : "";
  const campaign = params.get("campaign") ?? "";
  const tag = params.get("tag") ?? "";
  const assignment = params.get("assignment") ?? "all";
  const writableMembers = new Set(
    profile.members
      ?.filter((member) => member.role !== "viewer")
      .map((member) => member.id),
  );
  const [selected, setSelected] = useState(new Set<string>());
  const [bulkTag, setBulkTag] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const tagOptions = new Map(data.tags?.map((tag) => [tag.key, tag.name]));
  const campaigns = new Map<string, string>();
  for (const lead of data.leads) {
    for (const label of lead.tags ?? [])
      if (!tagOptions.has(label.toLowerCase()))
        tagOptions.set(label.toLowerCase(), label);
    const tracked = leadInquiryCampaign(lead);
    if (tracked) campaigns.set(tracked.toLowerCase(), tracked);
  }
  const setFilter = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  };
  useEffect(() => {
    if (params.get("new") === "1") {
      setEditor("new");
      const next = new URLSearchParams(params);
      next.delete("new");
      setParams(next, { replace: true });
    }
  }, [params, setParams]);
  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [search, status, source, campaign, tag, assignment]);
  const filtered = data.leads.filter(
    (l) =>
      matchesAssignment(
        assignment,
        l.assigneeId,
        profile.id,
        writableMembers,
      ) &&
      (status === "All" || l.status === status) &&
      (!source || leadOrigin(l) === source) &&
      (!campaign || leadInquiryCampaign(l)?.toLowerCase() === campaign) &&
      (!tag || l.tags?.some((item) => item.toLowerCase() === tag)) &&
      `${l.name} ${l.company} ${l.email} ${leadInquiryCampaign(l) ?? ""} ${l.tags?.join(" ") ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * 20, current * 20);
  const selectedIds = filtered
    .filter((lead) => selected.has(lead.id))
    .map((lead) => lead.id);
  const pageSelected =
    visible.length > 0 && visible.every((lead) => selected.has(lead.id));
  const updateTags = async (operation: "add" | "remove") => {
    setError("");
    setNotice("");
    const parsed = leadTagInput.safeParse(bulkTag);
    if (!parsed.success) {
      setError("Enter one tag of up to 40 characters.");
      return;
    }
    setBulkBusy(true);
    try {
      await mutate("leads/tags", "PUT", {
        ids: selectedIds,
        tag: parsed.data,
        operation,
      });
      setSelected(new Set());
      setBulkTag("");
      setNotice(
        operation === "add"
          ? "Tag added to selected leads."
          : "Tag removed from selected leads.",
      );
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBulkBusy(false);
    }
  };
  const exportCsv = () => {
    const rows = [
      [
        "Name",
        "Company",
        "Email",
        "Status",
        "Value (USD)",
        "Source",
        "Original campaign",
        "Inquiry campaign",
        "Tags",
      ],
      ...filtered.map((l) => [
        l.name,
        l.company,
        l.email,
        l.status,
        l.value,
        leadOriginLabels[leadOrigin(l)],
        leadCampaign(l) ?? "",
        leadInquiryCampaign(l) ?? "",
        l.tags?.join(", ") ?? "",
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        ["\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "glasscrm-leads.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-semibold flex-1">Leads</h2>
        <AssignmentFilter
          value={assignment}
          onChange={(value) => setFilter("assignment", value)}
        />
        <button className="btn" onClick={() => setEditor("new")}>
          Add lead
        </button>
        <Link className="btn btn-quiet" to="/tags">
          Manage tags
        </Link>
        <Link className="btn btn-quiet" to="/leads/import">
          Import CSV
        </Link>
        <button
          className="btn btn-quiet"
          onClick={exportCsv}
          disabled={!filtered.length}
        >
          Export filtered leads
        </button>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <label className="block">
          Filter by status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {["All", "New", "Contacted", "Qualified", "Unqualified"].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
        </label>
        <label className="block">
          Filter by source
          <select
            value={source}
            onChange={(event) => setFilter("source", event.target.value)}
          >
            <option value="">All sources</option>
            {[...leadOrigins, "unknown" as const].map((id) => (
              <option key={id} value={id}>
                {leadOriginLabels[id]}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          Filter by inquiry campaign
          <select
            value={campaign}
            onChange={(event) => setFilter("campaign", event.target.value)}
          >
            <option value="">All campaigns</option>
            {[...campaigns.entries()]
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <label className="block">
          Filter by tag
          <select
            value={tag}
            onChange={(event) => setFilter("tag", event.target.value)}
          >
            <option value="">All tags</option>
            {[...tagOptions.entries()]
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </select>
        </label>
      </div>
      {selectedIds.length > 0 && (
        <section
          className="card flex flex-wrap items-end gap-3"
          aria-label="Manage tags for selected leads"
        >
          <p className="self-center">{selectedIds.length} selected</p>
          <label>
            Tag for selected leads
            <input
              list="workspace-tag-options"
              value={bulkTag}
              maxLength={40}
              onChange={(event) => setBulkTag(event.target.value)}
              disabled={bulkBusy}
            />
          </label>
          <datalist id="workspace-tag-options">
            {[...tagOptions.values()].map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <button
            type="button"
            className="btn"
            disabled={bulkBusy || !bulkTag.trim() || selectedIds.length > 500}
            onClick={() => void updateTags("add")}
          >
            Add tag
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            disabled={bulkBusy || !bulkTag.trim() || selectedIds.length > 500}
            onClick={() => void updateTags("remove")}
          >
            Remove tag
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            disabled={bulkBusy}
            onClick={() => setSelected(new Set())}
          >
            Clear selection
          </button>
          {selectedIds.length > 500 && <p>Choose up to 500 leads at a time.</p>}
        </section>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div
        className="card leads-table overflow-x-auto"
        tabIndex={0}
        aria-label="Scrollable leads table"
      >
        <table className="w-full text-left">
          <caption className="sr-only">Workspace leads</caption>
          <thead>
            <tr>
              <th scope="col" className="p-3">
                <input
                  type="checkbox"
                  aria-label="Select leads on this page"
                  checked={pageSelected}
                  disabled={!visible.length || bulkBusy}
                  onChange={(event) => {
                    const next = new Set(selected);
                    for (const lead of visible) {
                      if (event.target.checked) next.add(lead.id);
                      else next.delete(lead.id);
                    }
                    setSelected(next);
                  }}
                />
              </th>
              {[
                "Name",
                "Company",
                "Source",
                "Tags",
                "Status",
                "Value",
                "Email",
                "Actions",
              ].map((s) => (
                <th scope="col" className="p-3" key={s}>
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((l) => (
              <tr key={l.id} className="border-t border-line">
                <td className="p-3">
                  <input
                    type="checkbox"
                    aria-label={`Select ${l.name} · ${l.email}`}
                    checked={selected.has(l.id)}
                    disabled={bulkBusy}
                    onChange={(event) => {
                      const next = new Set(selected);
                      if (event.target.checked) next.add(l.id);
                      else next.delete(l.id);
                      setSelected(next);
                    }}
                  />
                </td>
                <td className="p-3">
                  <Link className="underline" to={`/leads/${l.id}`}>
                    {l.name}
                  </Link>
                </td>
                <td className="p-3">{l.company}</td>
                <td className="p-3 min-w-32">
                  <LeadAttribution lead={l} />
                </td>
                <td className="p-3 min-w-28">
                  <LeadTags tags={l.tags ?? []} />
                </td>
                <td className="p-3">{l.status}</td>
                <td className="p-3 whitespace-nowrap">{currency(l.value)}</td>
                <td className="p-3">{l.email}</td>
                <td className="p-3">
                  <div className="flex gap-2">
                    <button
                      className="btn btn-quiet"
                      onClick={() => setEditor(l)}
                      aria-label={`Edit ${l.name}`}
                    >
                      Edit
                    </button>
                    <button
                      className="btn btn-danger"
                      disabled={busy}
                      aria-label={`Delete ${l.name}`}
                      onClick={async () => {
                        if (
                          !confirm(`Delete ${l.name}? This cannot be undone.`)
                        )
                          return;
                        setError("");
                        setBusy(true);
                        try {
                          await mutate(
                            `leads/${l.id}`,
                            "DELETE",
                            undefined,
                            l.updatedAt,
                          );
                        } catch (e) {
                          setError((e as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && (
          <p className="py-5">
            No leads match. Add a lead or change your search.
          </p>
        )}
      </div>
      <div className="flex items-center gap-4">
        <button
          className="btn btn-quiet"
          disabled={current === 1}
          onClick={() => setPage(current - 1)}
        >
          Previous
        </button>
        <span>
          Page {current} of {pages}, {filtered.length} leads
        </span>
        <button
          className="btn btn-quiet"
          disabled={current === pages}
          onClick={() => setPage(current + 1)}
        >
          Next
        </button>
      </div>
      {editor && (
        <Editor
          kind="leads"
          record={editor === "new" ? undefined : editor}
          close={() => setEditor(null)}
        />
      )}
    </section>
  );
}
