import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "../workspace";
import {
  stages,
  leadInput,
  leadOrigin,
  leadOrigins,
  leadOriginLabels,
  dealInput,
  type Lead,
  type Deal,
  type DealInput,
} from "../shared";
export function Editor({
  kind,
  record,
  sourceLead,
  startingStage,
  close,
}: {
  kind: "leads" | "deals";
  record?: Lead | Deal;
  sourceLead?: Lead;
  startingStage?: DealInput["stageId"];
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { data, mutate, profile } = useWorkspace();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const lead = kind === "leads" ? (record as Lead | undefined) : undefined;
  const deal = kind === "deals" ? (record as Deal | undefined) : undefined;
  const [stage, setStage] = useState(
    startingStage ?? deal?.stageId ?? (sourceLead ? "qualified" : "new"),
  );
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      aria-labelledby="editor-title"
      className="card w-[calc(100%-2rem)] max-w-lg max-h-[90vh] overflow-auto backdrop:bg-overlay"
    >
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          const form = new FormData(event.currentTarget);
          const tagText = String(form.get("tags") ?? "");
          const raw =
            kind === "leads"
              ? {
                  assigneeId: form.has("assigneeId")
                    ? form.get("assigneeId") || null
                    : undefined,
                  name: form.get("name"),
                  company: form.get("company"),
                  email: form.get("email"),
                  status: form.get("status"),
                  origin: form.get("origin") || undefined,
                  tags:
                    tagText === (lead?.tags?.join(", ") ?? "")
                      ? undefined
                      : tagText
                          .split(",")
                          .map((tag) => tag.trim())
                          .filter(Boolean),
                  phone: form.get("phone"),
                  value: Number(form.get("value")),
                }
              : {
                  assigneeId: form.has("assigneeId")
                    ? form.get("assigneeId") || null
                    : undefined,
                  title: form.get("title"),
                  leadId: sourceLead?.id ?? form.get("leadId"),
                  stageId: form.get("stageId"),
                  value: Number(form.get("value")),
                  probability:
                    stage === "won"
                      ? 100
                      : stage === "lost"
                        ? 0
                        : Number(form.get("probability")),
                  expectedCloseDate: form.get("expectedCloseDate") || null,
                  lossReason: stage === "lost" ? form.get("lossReason") : null,
                };
          const parsed = (kind === "leads" ? leadInput : dealInput).safeParse(
            raw,
          );
          if (!parsed.success) {
            setError(parsed.error.issues.map((i) => i.message).join("; "));
            return;
          }
          setBusy(true);
          try {
            await mutate(
              `${kind}${record ? `/${record.id}` : ""}`,
              record ? "PUT" : "POST",
              parsed.data,
              record?.updatedAt,
            );
            close();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 id="editor-title" className="text-xl font-semibold">
          {record ? "Edit" : "New"} {kind === "leads" ? "lead" : "deal"}
        </h2>
        <fieldset disabled={busy} className="space-y-3">
          {profile.members && (
            <label className="block">
              Assigned to
              <select
                name="assigneeId"
                defaultValue={
                  record?.assigneeId ?? sourceLead?.assigneeId ?? ""
                }
              >
                <option value="">Unassigned</option>
                {profile.members
                  .filter((member) => member.role !== "viewer")
                  .map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name} ({member.email})
                    </option>
                  ))}
              </select>
            </label>
          )}
          {kind === "leads" ? (
            <>
              <label className="block">
                Name
                <input
                  name="name"
                  defaultValue={lead?.name}
                  required
                  maxLength={200}
                  autoFocus
                />
              </label>
              <label className="block">
                Company
                <input
                  name="company"
                  defaultValue={lead?.company}
                  required
                  maxLength={200}
                />
              </label>
              <label className="block">
                Email
                <input
                  type="email"
                  name="email"
                  defaultValue={lead?.email}
                  required
                  maxLength={254}
                />
              </label>
              <label className="block">
                Phone
                <input
                  type="tel"
                  name="phone"
                  maxLength={60}
                  defaultValue={lead?.phone}
                />
              </label>
              {lead && leadOrigin(lead) === "unknown" && (
                <label className="block">
                  Original source
                  <select name="origin" defaultValue="">
                    <option value="">Source not recorded</option>
                    {leadOrigins.map((origin) => (
                      <option key={origin} value={origin}>
                        {leadOriginLabels[origin]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="block">
                Tags
                <input
                  name="tags"
                  defaultValue={lead?.tags?.join(", ")}
                  placeholder="e.g. Fitness, Warm lead"
                />
                <span className="block text-sm">
                  Separate tags with commas.
                </span>
              </label>
              <label className="block">
                Status
                <select name="status" defaultValue={lead?.status ?? "New"}>
                  {["New", "Contacted", "Qualified", "Unqualified"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <label className="block">
                Deal title
                <input
                  name="title"
                  defaultValue={
                    deal?.title ??
                    (sourceLead
                      ? `${sourceLead.company} opportunity`.slice(0, 200)
                      : undefined)
                  }
                  required
                  maxLength={200}
                  autoFocus
                />
              </label>
              <label className="block">
                Lead
                <select
                  aria-label="Lead"
                  name="leadId"
                  disabled={Boolean(sourceLead)}
                  defaultValue={deal?.leadId ?? sourceLead?.id ?? ""}
                  required
                >
                  <option value="" disabled>
                    Select a lead
                  </option>
                  {data.leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}, {l.company}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                Stage
                <select
                  name="stageId"
                  value={stage}
                  onChange={(event) =>
                    setStage(event.target.value as DealInput["stageId"])
                  }
                >
                  {stages.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                Expected close date
                <input
                  type="date"
                  name="expectedCloseDate"
                  defaultValue={deal?.expectedCloseDate ?? ""}
                />
              </label>
              {stage === "lost" && (
                <label className="block">
                  Loss reason
                  <input
                    name="lossReason"
                    defaultValue={deal?.lossReason ?? ""}
                    maxLength={500}
                    required
                  />
                </label>
              )}
              <label className="block">
                Probability (%)
                <input
                  type="number"
                  name="probability"
                  min={0}
                  max={100}
                  step={1}
                  defaultValue={deal?.probability ?? 20}
                  required
                />
              </label>
            </>
          )}
          <label className="block">
            Value (USD)
            <input
              type="number"
              name="value"
              min={0}
              max={1e12}
              step="0.01"
              defaultValue={record?.value ?? sourceLead?.value ?? 0}
              required
            />
          </label>
        </fieldset>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <button className="btn" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
