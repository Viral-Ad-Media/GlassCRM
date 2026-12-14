import { CalendarDays } from "lucide-react";
import { Link } from "react-router-dom";
import type { Appointment } from "../shared";

export function BookingStatus({ appointment }: { appointment?: Appointment }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <p className="flex items-center gap-2">
        <CalendarDays size={16} className="shrink-0" aria-hidden="true" />
        {appointment ? (
          <span>
            <strong>Meeting booked</strong> ·{" "}
            <time dateTime={appointment.startsAt}>
              {new Date(appointment.startsAt).toLocaleString(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </time>
          </span>
        ) : (
          <span>No meeting booked yet</span>
        )}
      </p>
      {appointment?.dealId && (
        <Link className="underline" to={`/pipeline/${appointment.dealId}`}>
          Open booked deal
        </Link>
      )}
    </div>
  );
}
