import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { LeadAttribution, LeadTags } from "../components/LeadAttribution";
import { AppointmentDetails } from "../components/AppointmentDetails";
import { Editor } from "../components/Editor";
import { currency, stages, isDealClosed, nextDealFollowUps } from "../shared";
import { useWorkspace } from "../workspace";
import { AnswerDetails, Timeline } from "./Activities";

function PreCallAnswers({ leadId }: { leadId: string }) {
  const { data } = useWorkspace();
  const activity = data.activities?.find(
    (item) => item.leadId === leadId && item.qualification,
  );
  return (
    <section
      className="card space-y-2 border-l-4 border-l-accent-2"
      aria-labelledby="record-pre-call-title"
    >
      <h3 id="record-pre-call-title" className="text-lg font-semibold">
        Pre-call answers
      </h3>
      {activity?.qualification ? (
        <>
          <p className="text-sm">
            Submitted{" "}
            <time dateTime={activity.createdAt}>
              {new Date(activity.createdAt).toLocaleString()}
            </time>
          </p>
          <AnswerDetails answers={activity.qualification} />
        </>
      ) : (
        <p>
          No answers submitted yet. They appear here after the prospect saves
          the questionnaire.
        </p>
      )}
    </section>
  );
}

export function LeadDetail() {
  const { id } = useParams();
  const { data, profile } = useWorkspace();
  const [editor, setEditor] = useState<"lead" | "deal">();
  const lead = data.leads.find((item) => item.id === id);
  if (!lead)
    return (
      <p>
        Lead not found.{" "}
        <Link className="underline" to="/leads">
          Back to leads
        </Link>
      </p>
    );
  const deals = data.deals.filter((deal) => deal.leadId === lead.id);
  const appointment = data.appointments?.find(
    (booking) => booking.leadId === lead.id,
  );
  return (
    <section className="space-y-5">
      <Link className="underline" to="/leads">
        ← Leads
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">{lead.name}</h2>
          <p>{lead.company}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {lead.status === "Qualified" && (
            <button className="btn" onClick={() => setEditor("deal")}>
              Create deal
            </button>
          )}
          <button className="btn btn-quiet" onClick={() => setEditor("lead")}>
            Edit lead
          </button>
        </div>
      </div>
      <PreCallAnswers leadId={lead.id} />
      <div className="grid md:grid-cols-2 gap-4">
        <section className="card space-y-2">
          <h3 className="font-semibold">Contact details</h3>
          {profile.members && (
            <p>
              Assigned to{" "}
              {profile.members.find(
                (member) =>
                  member.id === lead.assigneeId && member.role !== "viewer",
              )?.name ?? "Unassigned"}
            </p>
          )}
          <p>
            <a className="underline break-all" href={`mailto:${lead.email}`}>
              {lead.email}
            </a>
          </p>
          {lead.phone && <p>{lead.phone}</p>}
          <div className="space-y-1">
            <h4 className="text-sm font-semibold">Lead source</h4>
            <LeadAttribution lead={lead} />
          </div>
          <div className="space-y-1">
            <h4 className="text-sm font-semibold">Tags</h4>
            <LeadTags tags={lead.tags ?? []} />
          </div>
          <p>
            {lead.status} · {currency(lead.value)}
          </p>
        </section>
        <section
          className="card space-y-2"
          aria-labelledby="linked-deals-title"
        >
          <h3 className="font-semibold" id="linked-deals-title">
            Linked deals
          </h3>
          {deals.length ? (
            <ul className="space-y-2">
              {deals.map((deal) => (
                <li key={deal.id}>
                  <Link className="underline" to={`/pipeline/${deal.id}`}>
                    {deal.title}
                  </Link>{" "}
                  · {currency(deal.value)}
                </li>
              ))}
            </ul>
          ) : (
            <p>No linked deals.</p>
          )}
        </section>
      </div>
      {appointment && (
        <section className="card space-y-2">
          <h3 className="font-semibold">Booked meeting</h3>
          <AppointmentDetails
            key={appointment.leadId}
            appointment={appointment}
            phone={lead.phone}
          />
        </section>
      )}
      <Timeline key={lead.id} leadId={lead.id} />
      {editor === "lead" && (
        <Editor kind="leads" record={lead} close={() => setEditor(undefined)} />
      )}
      {editor === "deal" && (
        <Editor
          kind="deals"
          sourceLead={lead}
          close={() => setEditor(undefined)}
        />
      )}
    </section>
  );
}

export function DealDetail() {
  const { id } = useParams();
  const { data, profile } = useWorkspace();
  const [edit, setEdit] = useState(false);
  const deal = data.deals.find((item) => item.id === id);
  if (!deal)
    return (
      <p>
        Deal not found.{" "}
        <Link className="underline" to="/pipeline">
          Back to pipeline
        </Link>
      </p>
    );
  const lead = data.leads.find((item) => item.id === deal.leadId);
  const appointment = data.appointments?.find(
    (booking) => booking.dealId === deal.id,
  );
  const next = nextDealFollowUps(data.activities ?? []).get(deal.id);
  const closedAt =
    deal.closedAt ?? (isDealClosed(deal) ? deal.updatedAt : undefined);
  return (
    <section className="space-y-5">
      <Link className="underline" to="/pipeline">
        ← Pipeline
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">{deal.title}</h2>
          {lead && (
            <Link className="underline" to={`/leads/${lead.id}`}>
              {lead.name} · {lead.company}
            </Link>
          )}
        </div>
        <button className="btn" onClick={() => setEdit(true)}>
          Edit deal
        </button>
      </div>
      <PreCallAnswers leadId={deal.leadId} />
      <div className="grid md:grid-cols-2 gap-4">
        <section className="card space-y-2">
          <h3 className="font-semibold">Deal details</h3>
          {profile.members && (
            <p>
              Assigned to{" "}
              {profile.members.find(
                (member) =>
                  member.id === deal.assigneeId && member.role !== "viewer",
              )?.name ?? "Unassigned"}
            </p>
          )}
          <p>
            {currency(deal.value)} ·{" "}
            {stages.find((stage) => stage.id === deal.stageId)?.name} ·{" "}
            {deal.probability}% probability
          </p>
          <p>Expected close date: {deal.expectedCloseDate ?? "Unscheduled"}</p>
          {lead && (
            <div className="space-y-1">
              <h4 className="text-sm font-semibold">Lead source</h4>
              <LeadAttribution lead={lead} />
            </div>
          )}
          {closedAt && <p>Closed: {new Date(closedAt).toLocaleDateString()}</p>}
          {deal.lossReason && (
            <p className="break-words">Loss reason: {deal.lossReason}</p>
          )}
        </section>
        <section className="card space-y-2">
          <h3 className="font-semibold">Next action</h3>
          {appointment && (
            <AppointmentDetails
              key={appointment.leadId}
              appointment={appointment}
              phone={lead?.phone}
            />
          )}
          {next ? (
            <>
              <p>{next.text}</p>
              <p>Due {next.dueDate}</p>
            </>
          ) : (
            <p>No follow-up scheduled.</p>
          )}
        </section>
      </div>
      <Timeline key={deal.id} dealId={deal.id} relatedLeadId={deal.leadId} />
      {edit && (
        <Editor kind="deals" record={deal} close={() => setEdit(false)} />
      )}
    </section>
  );
}
