import { useState } from "react";
import { api, useWorkspace } from "../workspace";
import type { Appointment, BookingChange } from "../shared";

export function BookingActions({ appointment }: { appointment: Appointment }) {
  const { mutate, profile } = useWorkspace();
  const [action, setAction] = useState<BookingChange["action"]>();
  const [slots, setSlots] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const path = `bookings/${appointment.leadId}`;
  const future = Date.parse(appointment.startsAt) > Date.now();

  if (appointment.outcome)
    return (
      <p role={message ? "status" : undefined}>
        Meeting outcome ·{" "}
        {appointment.outcome === "attended" ? "Attended" : "No-show"}
      </p>
    );
  if (profile.workspace?.role === "viewer") return null;

  async function select(next: BookingChange["action"]) {
    setError("");
    setAction(next);
    if (next !== "reschedule") return;
    setSlots([]);
    setBusy(true);
    try {
      setSlots(await api<string[]>(path));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {!action ? (
        <div className="flex flex-wrap gap-2">
          {future ? (
            <>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => void select("reschedule")}
              >
                Reschedule meeting
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={() => void select("cancel")}
              >
                Cancel meeting
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => void select("outcome")}
            >
              Record meeting outcome
            </button>
          )}
        </div>
      ) : (
        <form
          className="space-y-3 rounded-md border border-line p-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const expected = appointment.startsAt;
            const email = form.get("email") === "on";
            const followUp = String(form.get("followUp") ?? "").trim();
            const dueDate = String(form.get("dueDate") ?? "");
            if (
              action === "outcome" &&
              Boolean(followUp) !== Boolean(dueDate)
            ) {
              setError("Enter both a follow-up and a due date.");
              return;
            }
            const input: BookingChange =
              action === "cancel"
                ? { action, expected, email }
                : action === "reschedule"
                  ? {
                      action,
                      expected,
                      email,
                      startsAt: String(form.get("startsAt")),
                    }
                  : {
                      action,
                      expected,
                      outcome:
                        form.get("outcome") === "no-show"
                          ? "no-show"
                          : "attended",
                      followUp: followUp
                        ? { text: followUp, dueDate }
                        : undefined,
                    };
            setBusy(true);
            setError("");
            try {
              await mutate(path, "PUT", input);
              setMessage(
                action === "outcome"
                  ? "Outcome saved."
                  : "Meeting rescheduled.",
              );
              setAction(undefined);
            } catch (failure) {
              setError((failure as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {action === "reschedule" && (
            <label className="block">
              New start time
              <select name="startsAt" required defaultValue="">
                <option value="">
                  {busy
                    ? "Loading available times…"
                    : slots.length
                      ? "Choose an available time"
                      : "No times available"}
                </option>
                {slots.map((slot) => (
                  <option key={slot} value={slot}>
                    {new Date(slot).toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
          )}
          {action === "outcome" ? (
            <>
              <label className="block">
                Outcome
                <select name="outcome">
                  <option value="attended">Attended</option>
                  <option value="no-show">No-show</option>
                </select>
              </label>
              <label className="block">
                Next follow-up (optional)
                <input name="followUp" maxLength={2000} />
              </label>
              <label className="block">
                Follow-up due date
                <input type="date" name="dueDate" />
              </label>
            </>
          ) : (
            <>
              {action === "cancel" && (
                <p>
                  Cancelling releases this time slot. The cancellation is
                  recorded in the lead’s activity.
                </p>
              )}
              <label className="flex items-center gap-2">
                <input name="email" type="checkbox" /> Email the prospect about
                this change
              </label>
            </>
          )}
          <div className="flex gap-2">
            <button
              className="btn"
              disabled={busy || (action === "reschedule" && !slots.length)}
            >
              {action === "cancel"
                ? "Confirm cancellation"
                : action === "reschedule"
                  ? "Confirm new time"
                  : "Save outcome"}
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={busy}
              onClick={() => {
                setAction(undefined);
                setError("");
              }}
            >
              Back
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
