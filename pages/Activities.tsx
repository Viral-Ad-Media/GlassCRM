import {
  AssignmentFilter,
  matchesAssignment,
} from "../components/AssignmentFilter";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  activityInput,
  localDate,
  type Activity,
  type Qualification,
} from "../shared";
import { LeadAttribution } from "../components/LeadAttribution";
import { MeetingAgenda } from "../components/MeetingAgenda";
import { BookingStatus } from "../components/BookingStatus";
import { useWorkspace } from "../workspace";

export function AnswerDetails({ answers }: { answers: Qualification }) {
  return (
    <dl className="mt-2 grid gap-3 sm:grid-cols-3">
      {(
        [
          ["Needs", answers.needs],
          ["Budget", answers.budget],
          ["Timeline", answers.timeline],
        ] as const
      ).map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-md bg-subtle p-3">
          <dt className="text-sm font-semibold">{label}</dt>
          <dd className="mt-1 whitespace-pre-wrap break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ActivityList({
  activities,
  links = false,
  hideLeadLink = false,
  showAnswers = true,
  showContact = false,
}: {
  activities: Activity[];
  links?: boolean;
  hideLeadLink?: boolean;
  showAnswers?: boolean;
  showContact?: boolean;
}) {
  const { data, mutate, profile } = useWorkspace();
  const members = new Map(
    profile.members?.map((member) => [member.id, member.name]),
  );
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState("");
  const leads = new Map(data.leads.map((lead) => [lead.id, lead]));
  const deals = new Map(data.deals.map((deal) => [deal.id, deal]));
  const bookings = new Map(
    data.appointments?.map((item) => [item.leadId, item]),
  );
  return (
    <>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {activities.length === 0 ? (
        <p>No activities yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {activities.map((activity) => {
            const deal = activity.dealId
              ? deals.get(activity.dealId)
              : undefined;
            const leadId = activity.leadId ?? deal?.leadId;
            const lead = leadId ? leads.get(leadId) : undefined;
            const record = deal?.title ?? lead?.name;
            return (
              <li
                className="py-3 flex flex-wrap justify-between items-center gap-3"
                key={activity.id}
              >
                <div className="min-w-0 flex-1 basis-56">
                  {showContact && lead && (
                    <div className="mb-2 flex flex-wrap justify-between items-start gap-2">
                      <div className="min-w-0">
                        <Link
                          className="font-semibold underline break-words"
                          to={`/leads/${lead.id}`}
                        >
                          {lead.name}
                        </Link>
                        <p className="text-sm break-words">
                          {lead.company} ·{" "}
                          <span className="break-all">{lead.email}</span>
                        </p>
                        <LeadAttribution lead={lead} />
                      </div>
                      {deal && (
                        <Link
                          className="underline text-sm break-words"
                          to={`/pipeline/${deal.id}`}
                        >
                          {deal.title}
                        </Link>
                      )}
                    </div>
                  )}
                  {showContact &&
                    activity.kind === "qualification" &&
                    leadId && (
                      <div className="mb-3 rounded-md border border-line px-3 py-2">
                        <BookingStatus appointment={bookings.get(leadId)} />
                      </div>
                    )}
                  <p className="capitalize text-sm">
                    {activity.kind === "qualification"
                      ? "Pre-call questions"
                      : activity.kind}
                    {activity.dueDate ? ` · Due ${activity.dueDate}` : ""}
                    {activity.completedAt && " · Completed"}
                    {activity.assigneeId &&
                      members.has(activity.assigneeId) &&
                      ` · Assigned to ${members.get(activity.assigneeId)}`}
                  </p>
                  <p className="text-sm opacity-80">
                    {activity.actorId
                      ? `Recorded by ${members.get(activity.actorId) ?? "Former teammate"} `
                      : "Recorded "}
                    <time dateTime={activity.createdAt}>
                      {new Date(activity.createdAt).toLocaleString()}
                    </time>
                    {activity.completedAt && (
                      <>
                        {" "}
                        ·{" "}
                        {activity.completedBy
                          ? `Finished by ${members.get(activity.completedBy) ?? "Former teammate"} `
                          : "Finished "}
                        <time dateTime={activity.completedAt}>
                          {new Date(activity.completedAt).toLocaleString()}
                        </time>
                      </>
                    )}
                  </p>
                  <p className="whitespace-pre-wrap break-words">
                    {activity.text}
                  </p>
                  {showAnswers && activity.qualification && (
                    <AnswerDetails answers={activity.qualification} />
                  )}
                  {links &&
                    !showContact &&
                    record &&
                    (!hideLeadLink || activity.dealId) && (
                      <Link
                        className="underline text-sm"
                        to={
                          activity.dealId
                            ? `/pipeline/${activity.dealId}`
                            : `/leads/${activity.leadId}`
                        }
                      >
                        {record}
                      </Link>
                    )}
                </div>
                {activity.kind === "task" && !activity.completedAt && (
                  <button
                    className="btn btn-quiet"
                    disabled={Boolean(busy)}
                    onClick={async () => {
                      setBusy(activity.id);
                      setError("");
                      try {
                        await mutate(
                          `activities/${activity.id}/complete`,
                          "PUT",
                        );
                      } catch (error) {
                        setError((error as Error).message);
                      } finally {
                        setBusy(undefined);
                      }
                    }}
                  >
                    Mark complete
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export function ActivityForm({
  leadId,
  dealId,
  initialKind = "note",
  onAdded,
}: {
  leadId?: string;
  dealId?: string;
  initialKind?: "note" | "task";
  onAdded?: () => void;
}) {
  const { mutate, profile } = useWorkspace();
  const [kind, setKind] = useState<string>(initialKind);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const target = event.currentTarget;
          const form = new FormData(target);
          const parsed = activityInput.safeParse({
            leadId,
            dealId,
            kind,
            text: form.get("text"),
            dueDate: kind === "task" ? form.get("dueDate") : undefined,
            assigneeId:
              kind === "task" ? form.get("assigneeId") || undefined : undefined,
          });
          if (!parsed.success) {
            setError(
              parsed.error.issues[0]?.message ?? "Check the activity fields.",
            );
            return;
          }
          setBusy(true);
          setError("");
          try {
            await mutate("activities", "POST", parsed.data);
            target.reset();
            setKind(initialKind);
            onAdded?.();
          } catch (error) {
            setError((error as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy} className="space-y-3">
          <div className="flex flex-wrap gap-4">
            {initialKind !== "task" && (
              <label>
                Activity type
                <select
                  value={kind}
                  onChange={(event) => setKind(event.target.value)}
                >
                  <option value="note">Note</option>
                  <option value="call">Call</option>
                  <option value="meeting">Meeting</option>
                  <option value="task">Follow-up task</option>
                </select>
              </label>
            )}
            {kind === "task" && profile.members && (
              <label>
                Assign follow-up to
                <select name="assigneeId">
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
            {kind === "task" && (
              <label>
                Due date
                <input
                  type="date"
                  name="dueDate"
                  defaultValue={localDate()}
                  required
                />
              </label>
            )}
          </div>
          <label className="block">
            Details
            <textarea
              className="block w-full"
              name="text"
              required
              maxLength={2000}
              rows={3}
            />
          </label>
          <button className="btn">
            {initialKind === "task" ? "Schedule follow-up" : "Add activity"}
          </button>
        </fieldset>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
}

export function Timeline({
  leadId,
  dealId,
  relatedLeadId,
}: {
  leadId?: string;
  dealId?: string;
  relatedLeadId?: string;
}) {
  const { data } = useWorkspace();
  const [filter, setFilter] = useState("all");
  const relatedDeals = new Set(
    data.deals.filter((deal) => deal.leadId === leadId).map((deal) => deal.id),
  );
  const activities = (data.activities ?? []).filter((activity) => {
    const related = dealId
      ? activity.dealId === dealId ||
        (relatedLeadId &&
          activity.leadId === relatedLeadId &&
          activity.kind === "qualification")
      : activity.leadId === leadId ||
        Boolean(activity.dealId && relatedDeals.has(activity.dealId));
    return related && (filter === "all" || activity.kind === filter);
  });
  return (
    <section className="card space-y-4">
      <h3 className="text-lg font-semibold">Activity history</h3>
      <ActivityForm leadId={leadId} dealId={dealId} />
      <label className="block max-w-xs">
        Filter activity
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="all">All activity</option>
          <option value="note">Notes</option>
          <option value="call">Calls</option>
          <option value="meeting">Meetings</option>
          <option value="task">Follow-ups</option>
          <option value="stage">Deal stages</option>
          <option value="email">Emails</option>
          <option value="qualification">Pre-call answers</option>
        </select>
      </label>
      <ActivityList
        activities={activities}
        links={Boolean(leadId)}
        hideLeadLink={Boolean(leadId)}
        showAnswers={false}
      />
    </section>
  );
}

export default function Activities() {
  const { data, refresh, profile } = useWorkspace();
  const [assignment, setAssignment] = useState("all");
  const writableMembers = new Set(
    profile.members
      ?.filter((member) => member.role !== "viewer")
      .map((member) => member.id),
  );
  useEffect(() => {
    const update = () => {
      void refresh().catch(() => undefined);
    };
    update();
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, [refresh]);
  const today = localDate();
  const tasks = (data.activities ?? [])
    .filter(
      (activity) =>
        activity.kind === "task" &&
        !activity.completedAt &&
        activity.dueDate &&
        matchesAssignment(
          assignment,
          activity.assigneeId,
          profile.id,
          writableMembers,
        ),
    )
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const meetings = (data.appointments ?? []).map((appointment) => ({
    appointment,
    date: localDate(new Date(appointment.startsAt)),
  }));
  const groups = [
    {
      title: "Today",
      tasks: tasks.filter((task) => task.dueDate === today),
      meetings: meetings.filter((item) => item.date === today),
    },
    {
      title: "Overdue",
      tasks: tasks.filter((task) => task.dueDate! < today),
      meetings: [],
    },
    {
      title: "Upcoming",
      tasks: tasks.filter((task) => task.dueDate! > today),
      meetings: meetings.filter((item) => item.date > today),
    },
  ];
  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-semibold">Follow-ups</h2>
      <AssignmentFilter value={assignment} onChange={setAssignment} />
      {groups.map((group) => (
        <section
          className="card space-y-2"
          key={group.title}
          aria-label={group.title}
        >
          <h3 className="font-semibold">{group.title}</h3>
          {group.meetings.length > 0 && (
            <>
              <h4 className="text-sm font-semibold">Booked meetings</h4>
              <MeetingAgenda
                appointments={group.meetings.map((item) => item.appointment)}
              />
            </>
          )}
          {(group.tasks.length > 0 || group.meetings.length === 0) && (
            <ActivityList activities={group.tasks} links />
          )}
        </section>
      ))}
    </section>
  );
}
