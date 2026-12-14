import { Link } from "react-router-dom";
import type { Appointment } from "../shared";
import { useWorkspace } from "../workspace";
import { MeetingLocation } from "./MeetingLocation";

export function MeetingAgenda({
  appointments,
}: {
  appointments: Appointment[];
}) {
  const { data } = useWorkspace();
  const leads = new Map(data.leads.map((lead) => [lead.id, lead]));
  return (
    <ul aria-label="Booked meetings" className="divide-y divide-line">
      {appointments.map((appointment) => {
        const lead = leads.get(appointment.leadId);
        const target = appointment.dealId
          ? `/pipeline/${appointment.dealId}`
          : `/leads/${appointment.leadId}`;
        return (
          <li
            key={`${appointment.leadId}-${appointment.startsAt}`}
            className="space-y-1 py-3"
          >
            <Link className="font-semibold underline break-words" to={target}>
              {lead?.name ?? "Introduction meeting"}
            </Link>
            {lead && <p className="text-sm break-words">{lead.company}</p>}
            <p className="text-sm">
              <time dateTime={appointment.startsAt}>
                {new Date(appointment.startsAt).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </p>
            <MeetingLocation
              meeting={appointment.meeting}
              contactPhone={appointment.contactPhone || lead?.phone}
            />
          </li>
        );
      })}
    </ul>
  );
}
