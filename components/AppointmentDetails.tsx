import { BookingActions } from "./BookingActions";
import { useState } from "react";
import { meetingInput, type Appointment, type MeetingSetting } from "../shared";
import { useWorkspace } from "../workspace";
import { MeetingFields, meetingFormValue } from "./MeetingFields";
import { MeetingLocation } from "./MeetingLocation";

export function AppointmentDetails({
  appointment,
  phone,
}: {
  appointment: Appointment;
  phone?: string;
}) {
  const { data, mutate, profile } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const initial: MeetingSetting =
    appointment.meeting?.method === "phone"
      ? { method: "phone" }
      : (appointment.meeting ?? data.settings.meeting ?? { method: "phone" });
  return (
    <div className="space-y-2">
      <p>
        Introduction booked:{" "}
        <time dateTime={appointment.startsAt}>
          {new Date(appointment.startsAt).toLocaleString()}
        </time>
      </p>
      <MeetingLocation
        meeting={appointment.meeting}
        contactPhone={appointment.contactPhone || phone}
      />
      {profile.workspace?.role === "viewer" ? null : editing ? (
        <form
          className="space-y-3 rounded-md border border-line p-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            const form = new FormData(event.currentTarget);
            const meeting = meetingInput.safeParse(meetingFormValue(form));
            if (!meeting.success) {
              setError("Enter a valid HTTPS link or meeting address.");
              return;
            }
            const email = form.get("email") === "on";
            setBusy(true);
            try {
              await mutate(`bookings/${appointment.leadId}/location`, "PUT", {
                meeting: meeting.data,
                email,
              });
              setMessage(
                email
                  ? "Meeting details saved. Email queued."
                  : "Meeting details saved.",
              );
              setEditing(false);
            } catch (error) {
              setError((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy} className="space-y-2">
            <MeetingFields initial={initial} />
            <label className="flex items-center gap-2">
              <input type="checkbox" name="email" /> Email updated details to
              the prospect
            </label>
            <div className="flex flex-wrap gap-2">
              <button className="btn">
                {busy ? "Saving…" : "Save meeting details"}
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => {
                  setEditing(false);
                  setError("");
                }}
              >
                Cancel
              </button>
            </div>
          </fieldset>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </form>
      ) : (
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => {
            setMessage("");
            setEditing(true);
          }}
        >
          {appointment.meeting
            ? "Change meeting details"
            : "Add meeting details"}
        </button>
      )}
      {message && <p role="status">{message}</p>}
      <BookingActions key={appointment.startsAt} appointment={appointment} />
    </div>
  );
}
