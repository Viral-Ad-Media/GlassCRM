import { useState } from "react";
import { useWorkspace } from "../workspace";
import { MeetingFields, meetingFormValue } from "../components/MeetingFields";
import { defaultWorkspaceId, settingsInput } from "../shared";
export default function Settings() {
  const { data, mutate, profile } = useWorkspace();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <section className="max-w-2xl space-y-5">
      <h2 className="text-2xl font-semibold">Settings</h2>
      <form
        className="card space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setMessage("");
          setError("");
          const form = new FormData(event.currentTarget);
          const parsed = settingsInput.safeParse({
            onboarded: data.settings.onboarded,
            intakeEnabled: form.get("intakeEnabled") === "on",
            meeting: meetingFormValue(form),
            workspaceName: form.get("workspaceName"),
            supportEmail: form.get("supportEmail"),
            appearance: form.get("appearance"),
          });
          if (!parsed.success) {
            setError(parsed.error.issues.map((i) => i.message).join("; "));
            return;
          }
          setBusy(true);
          try {
            await mutate("settings", "PUT", parsed.data);
            setMessage("Changes saved");
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset
          disabled={
            busy ||
            profile.workspace?.role === "member" ||
            profile.workspace?.role === "viewer"
          }
          className="space-y-4"
        >
          <label className="block">
            Workspace name
            <input
              name="workspaceName"
              required
              maxLength={200}
              defaultValue={data.settings.workspaceName}
            />
          </label>
          <label className="block">
            Support email
            <input
              type="email"
              name="supportEmail"
              maxLength={254}
              defaultValue={data.settings.supportEmail}
            />
          </label>
          <label className="block">
            Appearance
            <select name="appearance" defaultValue={data.settings.appearance}>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </select>
          </label>
          <div className="border-t border-line pt-3 space-y-2">
            <h3 className="font-semibold">Lead capture and booking</h3>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                name="intakeEnabled"
                defaultChecked={data.settings.intakeEnabled}
              />
              Accept website inquiries
            </label>
            <p className="text-sm">
              Needs a configured email sender so prospects can receive a private
              booking link.
            </p>
            <MeetingFields
              initial={data.settings.meeting ?? { method: "phone" }}
            />
            <p className="text-sm">
              New booking confirmations include these joining details.
            </p>
            <a
              className="underline"
              href={
                profile.workspace && profile.workspace.id !== defaultWorkspaceId
                  ? `/inquire?workspace=${profile.workspace.id}`
                  : "/inquire"
              }
              target="_blank"
              rel="noreferrer"
            >
              Open inquiry form
            </a>
          </div>
        </fieldset>
        <p>
          Support email is contact information. Configure the sender separately
          for inquiry and booking emails.
        </p>
        <button
          className="btn"
          disabled={
            busy ||
            profile.workspace?.role === "member" ||
            profile.workspace?.role === "viewer"
          }
        >
          {busy ? "Saving…" : "Save changes"}
        </button>
        {message && <p role="status">{message}</p>}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
