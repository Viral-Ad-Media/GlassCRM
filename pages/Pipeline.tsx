import {
  AssignmentFilter,
  matchesAssignment,
} from "../components/AssignmentFilter";
import { Link } from "react-router-dom";
import { useState } from "react";
import { useWorkspace } from "../workspace";
import {
  currency,
  isDealClosed,
  localDate,
  nextDealFollowUps,
  stages,
  type Deal,
  type DealInput,
} from "../shared";
import { LeadAttribution } from "../components/LeadAttribution";
import { Editor } from "../components/Editor";
import { ActivityForm } from "./Activities";

const views = [
  ["all", "All deals"],
  ["overdue", "Overdue"],
  ["today", "Due today"],
  ["unscheduled", "No follow-up"],
] as const;
type View = (typeof views)[number][0];
export default function Pipeline() {
  const { data, search, mutate, profile } = useWorkspace();
  const [editor, setEditor] = useState<Deal | "new" | null>(null);
  const [startingStage, setStartingStage] = useState<DealInput["stageId"]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [view, setView] = useState<View>("all");
  const [assignment, setAssignment] = useState("all");
  const writableMembers = new Set(
    profile.members
      ?.filter((member) => member.role !== "viewer")
      .map((member) => member.id),
  );
  const [scheduling, setScheduling] = useState<string>();
  const [completing, setCompleting] = useState<string>();
  const [notice, setNotice] = useState("");
  const today = localDate();
  const nextByDeal = nextDealFollowUps(data.activities ?? []);
  const bookingsByDeal = new Map(
    data.appointments?.map((appointment) => [
      appointment.dealId,
      appointment.startsAt,
    ]),
  );
  const leadsById = new Map(data.leads.map((lead) => [lead.id, lead]));
  const query = search.toLowerCase();
  const matches = data.deals.filter((deal) => {
    if (
      !matchesAssignment(
        assignment,
        deal.assigneeId,
        profile.id,
        writableMembers,
      )
    )
      return false;
    const lead = leadsById.get(deal.leadId);
    return `${deal.title} ${lead?.name ?? ""} ${lead?.company ?? ""}`
      .toLowerCase()
      .includes(query);
  });
  const buckets = {
    all: matches,
    overdue: [] as Deal[],
    today: [] as Deal[],
    unscheduled: [] as Deal[],
  };
  for (const deal of matches) {
    if (isDealClosed(deal)) continue;
    const due = nextByDeal.get(deal.id)?.dueDate;
    if (!due) buckets.unscheduled.push(deal);
    else if (due < today) buckets.overdue.push(deal);
    else if (due === today) buckets.today.push(deal);
  }
  const visible = buckets[view];
  const completeFollowUp = async (id: string) => {
    setError("");
    setNotice("");
    setCompleting(id);
    try {
      await mutate(`activities/${id}/complete`, "PUT");
      setNotice("Follow-up completed.");
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setCompleting(undefined);
    }
  };
  const move = async (deal: Deal, stageId: DealInput["stageId"]) => {
    if (busy || deal.stageId === stageId) return;
    if (stageId === "lost") {
      setStartingStage(stageId);
      setEditor(deal);
      return;
    }
    setBusy(true);
    setError("");
    const { title, leadId, value, probability } = deal;
    try {
      await mutate(
        `deals/${deal.id}`,
        "PUT",
        {
          title,
          leadId,
          value,
          probability: stageId === "won" ? 100 : probability,
          stageId,
        },
        deal.updatedAt,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setDragged(null);
    }
  };
  return (
    <section className="space-y-5">
      <div className="flex gap-3 flex-wrap items-center">
        <h2 className="text-2xl font-semibold flex-1">Pipeline</h2>
        <AssignmentFilter value={assignment} onChange={setAssignment} />
        <button
          className="btn"
          disabled={!data.leads.length}
          onClick={() => setEditor("new")}
        >
          Add deal
        </button>
      </div>
      {!data.leads.length && <p>Add a lead before creating a deal.</p>}
      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Pipeline follow-up filters"
      >
        {views.map(([id, label]) => (
          <button
            key={id}
            className={view === id ? "btn" : "btn btn-quiet"}
            aria-pressed={view === id}
            onClick={() => {
              setView(id);
              setScheduling(undefined);
            }}
          >
            {label} ({buckets[id].length})
          </button>
        ))}
      </div>
      {view !== "all" && !visible.length && (
        <p role="status">No open deals match this follow-up filter.</p>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div
        className="pipeline-board overflow-x-auto pb-4"
        tabIndex={0}
        aria-label="Sales pipeline"
      >
        <div className="flex gap-4 w-max">
          {stages.map((stage) => {
            const deals = visible.filter((deal) => deal.stageId === stage.id);
            if (stage.id !== "won" && stage.id !== "lost") {
              deals.sort((a, b) =>
                (nextByDeal.get(a.id)?.dueDate ?? "9999-12-31").localeCompare(
                  nextByDeal.get(b.id)?.dueDate ?? "9999-12-31",
                ),
              );
            }
            return (
              <section
                key={stage.id}
                className="pipeline-column flex flex-col max-h-[70vh]"
                aria-label={`${stage.name} deals`}
                onDragOver={(e) => {
                  if (dragged && !busy) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData("text/plain");
                  const deal = data.deals.find(
                    (d) => d.id === id && id === dragged,
                  );
                  if (deal) void move(deal, stage.id);
                  setDragged(null);
                }}
              >
                <h3 className="font-semibold">
                  {stage.name} ({deals.length})
                </h3>
                <p className="text-sm mb-3">
                  {currency(deals.reduce((sum, d) => sum + d.value, 0))}
                </p>
                <div className="space-y-3 overflow-y-auto flex-1 min-h-32 p-1">
                  {deals.map((deal) => {
                    const next = nextByDeal.get(deal.id);
                    const lead = leadsById.get(deal.leadId);
                    const booking = bookingsByDeal.get(deal.id);
                    return (
                      <article
                        key={deal.id}
                        className="card space-y-3"
                        draggable={!busy && scheduling !== deal.id}
                        onDragStart={(e) => {
                          setDragged(deal.id);
                          e.dataTransfer.setData("text/plain", deal.id);
                          e.dataTransfer.effectAllowed = "move";
                        }}
                        onDragEnd={() => setDragged(null)}
                      >
                        <h4 className="font-semibold break-words">
                          <Link
                            className="underline"
                            to={`/pipeline/${deal.id}`}
                          >
                            {deal.title}
                          </Link>
                        </h4>
                        <p>
                          {currency(deal.value)} / {deal.probability}%
                        </p>
                        <p className="text-sm">
                          {lead?.name}
                          {lead?.company ? ` · ${lead.company}` : ""}
                        </p>
                        {lead && <LeadAttribution lead={lead} />}
                        {booking && (
                          <p className="text-sm font-semibold">
                            Introduction booked ·{" "}
                            {new Date(booking).toLocaleString()}
                          </p>
                        )}
                        {!isDealClosed(deal) && (
                          <div className="rounded bg-subtle p-3 space-y-2">
                            <p className="font-semibold text-sm">
                              Next follow-up
                            </p>
                            {next ? (
                              <>
                                <p className="text-sm break-words whitespace-pre-wrap">
                                  {next.text}
                                </p>
                                <p
                                  className={
                                    next.dueDate < today
                                      ? "error text-sm"
                                      : "text-sm"
                                  }
                                >
                                  {next.dueDate < today
                                    ? `Overdue · ${next.dueDate}`
                                    : next.dueDate === today
                                      ? "Due today"
                                      : `Due ${next.dueDate}`}
                                </p>
                                <button
                                  className="btn btn-quiet"
                                  disabled={Boolean(completing)}
                                  aria-label={`Complete follow-up for ${deal.title}`}
                                  onClick={() => void completeFollowUp(next.id)}
                                >
                                  {completing === next.id
                                    ? "Completing…"
                                    : "Mark complete"}
                                </button>
                              </>
                            ) : (
                              <p className="text-sm">No follow-up scheduled</p>
                            )}
                            {scheduling === deal.id ? (
                              <>
                                <ActivityForm
                                  dealId={deal.id}
                                  initialKind="task"
                                  onAdded={() => {
                                    setScheduling(undefined);
                                    setNotice("Follow-up scheduled.");
                                  }}
                                />
                                <button
                                  className="btn btn-quiet"
                                  onClick={() => setScheduling(undefined)}
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <button
                                className="btn btn-quiet"
                                aria-label={`Add follow-up for ${deal.title}`}
                                onClick={() => {
                                  setScheduling(deal.id);
                                  setNotice("");
                                }}
                              >
                                Add follow-up
                              </button>
                            )}
                          </div>
                        )}
                        <label className="block text-sm">
                          Stage for {deal.title}
                          <select
                            disabled={busy}
                            value={deal.stageId}
                            onChange={(e) =>
                              void move(
                                deal,
                                e.target.value as DealInput["stageId"],
                              )
                            }
                          >
                            {stages.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="flex gap-2">
                          <button
                            className="btn btn-quiet"
                            aria-label={`Edit ${deal.title}`}
                            onClick={() => setEditor(deal)}
                          >
                            Edit
                          </button>
                          <button
                            className="btn btn-danger"
                            disabled={busy}
                            aria-label={`Delete ${deal.title}`}
                            onClick={async () => {
                              if (
                                !confirm(
                                  `Delete ${deal.title}? This cannot be undone.`,
                                )
                              )
                                return;
                              setBusy(true);
                              setError("");
                              try {
                                await mutate(
                                  `deals/${deal.id}`,
                                  "DELETE",
                                  undefined,
                                  deal.updatedAt,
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
                      </article>
                    );
                  })}
                  {!deals.length && (
                    <p className="card pipeline-empty">No deals</p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      {editor && (
        <Editor
          kind="deals"
          record={editor === "new" ? undefined : editor}
          startingStage={startingStage}
          close={() => {
            setEditor(null);
            setStartingStage(undefined);
          }}
        />
      )}
    </section>
  );
}
