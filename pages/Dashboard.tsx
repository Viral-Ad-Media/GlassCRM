import { Bell } from "lucide-react";
import { MeetingAgenda } from "../components/MeetingAgenda";
import { BookingStatus } from "../components/BookingStatus";
import { Link } from "react-router-dom";
import { Onboarding } from "./Onboarding";
import { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { useWorkspace } from "../workspace";
import {
  metrics,
  currency,
  localDate,
  leadOrigin,
  leadOrigins,
  leadOriginLabels,
  leadInquiryCampaign,
} from "../shared";
export default function Dashboard() {
  const { data } = useWorkspace();
  const [days, setDays] = useState(30);
  const latestAnswer = data.activities?.find(
    (activity) => activity.kind === "qualification" && activity.qualification,
  );
  const latestLead =
    latestAnswer && data.leads.find((lead) => lead.id === latestAnswer.leadId);
  const latestBooking =
    latestLead &&
    data.appointments?.find((booking) => booking.leadId === latestLead.id);
  const upcoming = (data.appointments ?? []).filter(
    (meeting) => Date.parse(meeting.startsAt) >= Date.now(),
  );
  const today = localDate();
  const month = today.slice(0, 7);
  const due = (data.activities ?? []).filter(
    (activity) =>
      activity.kind === "task" &&
      activity.dueDate === today &&
      !activity.completedAt,
  );
  const open = data.deals.filter(
    (deal) => deal.stageId !== "won" && deal.stageId !== "lost",
  );
  const closed = data.deals.filter(
    (deal) =>
      (deal.stageId === "won" || deal.stageId === "lost") &&
      localDate(new Date(deal.closedAt ?? deal.updatedAt)).startsWith(month),
  );
  const originCounts = { manual: 0, inquiry: 0, csv: 0, unknown: 0 };
  const campaigns = new Map<string, { name: string; count: number }>();
  for (const lead of data.leads) {
    originCounts[leadOrigin(lead)] += 1;
    const name = leadInquiryCampaign(lead);
    if (name) {
      const key = name.toLowerCase();
      const current = campaigns.get(key);
      campaigns.set(key, {
        name: current?.name ?? name,
        count: (current?.count ?? 0) + 1,
      });
    }
  }
  const topCampaigns = [...campaigns.entries()]
    .sort(
      (a, b) => b[1].count - a[1].count || a[1].name.localeCompare(b[1].name),
    )
    .slice(0, 5);
  const summary = metrics(data.deals, days);
  const revenue = Array.from({ length: days }, (_, i) => {
    const date = new Date(Date.now() - (days - 1 - i) * 86400000)
      .toISOString()
      .slice(0, 10);
    return {
      date,
      value: data.deals
        .filter(
          (d) =>
            d.stageId === "won" &&
            (d.closedAt ?? d.updatedAt).slice(0, 10) === date,
        )
        .reduce((sum, d) => sum + d.value, 0),
    };
  });
  return (
    <section className="space-y-6">
      <section
        className="card bg-subtle border-l-4 border-l-accent-2"
        aria-labelledby="dashboard-activity"
      >
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-4">
          <div className="flex flex-1 basis-64 items-start gap-3 min-w-0">
            <span className="rounded-lg bg-panel p-3">
              <Bell size={22} aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="text-lg font-semibold" id="dashboard-activity">
                {latestAnswer ? "Pre-call answers received" : "Activity"}
              </h2>
              {latestLead ? (
                <p className="break-words">
                  {latestLead.name} · {latestLead.company} ·{" "}
                  <span className="break-all">{latestLead.email}</span>
                </p>
              ) : !latestAnswer ? (
                <p>No pre-call answers yet.</p>
              ) : null}
              {latestLead && <BookingStatus appointment={latestBooking} />}
              {latestAnswer && (
                <p className="text-sm">
                  Latest response{" "}
                  <time dateTime={latestAnswer.createdAt}>
                    {new Date(latestAnswer.createdAt).toLocaleString()}
                  </time>
                </p>
              )}
            </div>
          </div>
          <Link
            className="btn shrink-0"
            to={
              latestAnswer
                ? "/notifications?type=qualification"
                : "/notifications"
            }
          >
            {latestAnswer ? "Review pre-call answers" : "Open activity"}
          </Link>
        </div>
      </section>
      <div className="flex flex-wrap items-center gap-4">
        <h2 className="text-2xl font-semibold flex-1">Overview</h2>
        <label>
          Reporting period
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={365}>Last 365 days</option>
          </select>
        </label>
      </div>
      <Onboarding />
      <section className="card space-y-2" aria-labelledby="dashboard-meetings">
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <h3 id="dashboard-meetings" className="font-semibold">
            Upcoming meetings
          </h3>
          <Link className="underline" to="/activities">
            View schedule
          </Link>
        </div>
        {upcoming.length ? (
          <MeetingAgenda appointments={upcoming.slice(0, 3)} />
        ) : (
          <p>No upcoming meetings booked.</p>
        )}
      </section>
      <section
        className="card space-y-4"
        aria-labelledby="dashboard-lead-sources"
      >
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h3 id="dashboard-lead-sources" className="text-lg font-semibold">
            Lead sources
          </h3>
          <Link className="underline" to="/leads">
            View all leads
          </Link>
        </div>
        <ul className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {[...leadOrigins, "unknown" as const].map((id) => (
            <li key={id}>
              <Link
                className="block rounded-md border border-line p-3 hover:bg-subtle"
                to={`/leads?source=${id}`}
              >
                <span className="block text-sm">{leadOriginLabels[id]}</span>
                <strong className="text-xl">{originCounts[id]}</strong>
              </Link>
            </li>
          ))}
        </ul>
        <div className="space-y-2">
          <h4 className="font-semibold">Top inquiry campaigns</h4>
          {topCampaigns.length ? (
            <ul className="flex flex-wrap gap-2">
              {topCampaigns.map(([key, { name, count }]) => (
                <li key={key}>
                  <Link
                    className="btn btn-quiet"
                    to={`/leads?${new URLSearchParams({ campaign: key })}`}
                  >
                    {name} · {count}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">No tagged inquiry campaigns yet.</p>
          )}
        </div>
      </section>
      <div className="grid md:grid-cols-3 gap-4">
        <section className="card space-y-2">
          <h3 className="font-semibold">Due today</h3>
          <p>{due.length} follow-ups</p>
          {due.slice(0, 3).map((task) => (
            <p key={task.id} className="break-words">
              {task.text}
            </p>
          ))}
          <Link className="underline" to="/activities">
            View follow-ups
          </Link>
        </section>
        <section className="card space-y-2">
          <h3 className="font-semibold">Open pipeline</h3>
          <p>
            {currency(open.reduce((sum, deal) => sum + deal.value, 0))} across{" "}
            {open.length} deals
          </p>
          <Link className="underline" to="/pipeline">
            View pipeline
          </Link>
        </section>
        <section className="card space-y-2">
          <h3 className="font-semibold">Closed this month</h3>
          <p>
            {closed.filter((deal) => deal.stageId === "won").length} won ·{" "}
            {closed.filter((deal) => deal.stageId === "lost").length} lost
          </p>
          <p>
            {currency(
              closed
                .filter((deal) => deal.stageId === "won")
                .reduce((sum, deal) => sum + deal.value, 0),
            )}{" "}
            won
          </p>
        </section>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          ["Won deal value", currency(summary.revenue)],
          [
            "Active leads",
            String(data.leads.filter((l) => l.status !== "Unqualified").length),
          ],
          ["Open deals", String(summary.open)],
          ["Win rate", `${summary.winRate}%`],
        ].map(([name, value]) => (
          <div className="card" key={name}>
            <h3>{name}</h3>
            <p className="text-3xl font-semibold mt-3">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid xl:grid-cols-2 gap-4">
        <section className="card">
          <h3 className="font-semibold">Won value by day (USD)</h3>
          <div className="h-80 mt-4 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenue}>
                <XAxis dataKey="date" minTickGap={40} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" fill="var(--color-accent-2)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <details>
            <summary>View revenue data</summary>
            <ul className="max-h-48 overflow-auto">
              {revenue.map((row) => (
                <li key={row.date}>
                  {row.date}: {currency(row.value)}
                </li>
              ))}
            </ul>
          </details>
        </section>
        <section className="card">
          <h3 className="font-semibold">Current pipeline volume</h3>
          <div className="h-80 mt-4 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.volume} layout="vertical">
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={100} />
                <Tooltip />
                <Bar dataKey="value" fill="var(--color-accent-2)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <ul>
            {summary.volume.map((row) => (
              <li key={row.name}>
                {row.name}: {row.value}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}
