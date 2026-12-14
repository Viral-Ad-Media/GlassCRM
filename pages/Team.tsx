import { useEffect, useState } from "react";
import { api, openWorkspace, useWorkspace } from "../workspace";
import type { WorkspaceMember, WorkspaceSummary } from "../shared";

type Invitation = { email: string; role: string; expiresAt: string };

export default function Team() {
  const { profile } = useWorkspace();
  const role = profile.workspace?.role;
  const canManage = role === "owner" || role === "admin";
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void api<WorkspaceMember[]>("team").then(
      (team) => {
        if (active) setMembers(team);
      },
      (failure: Error) => {
        if (active) setError(failure.message);
      },
    );
    if (canManage)
      void api<Invitation[]>("team/invitations").then(
        (result) => {
          if (active) setInvitations(result);
        },
        (failure: Error) => {
          if (active) setError(failure.message);
        },
      );
    return () => {
      active = false;
    };
  }, [canManage]);

  async function invite(email: string, invitationRole: string | null) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      setInvitations(
        await api<Invitation[]>(
          "team/invitations",
          invitationRole ? "POST" : "DELETE",
          invitationRole ? { email, role: invitationRole } : { email },
        ),
      );
      setMessage(
        invitationRole
          ? "Invitation requested. Check the pending list for its expiry."
          : "Invitation revoked.",
      );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function update(email: string, nextRole: string | null) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      setMembers(
        await api<WorkspaceMember[]>("team", "PUT", { email, role: nextRole }),
      );
      setMessage(
        nextRole ? "Workspace access saved." : "Workspace access removed.",
      );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="max-w-3xl space-y-5">
      <h2 className="text-2xl font-semibold">Workspace team</h2>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <ul className="card divide-y divide-line">
        {members.map((member) => (
          <li
            key={member.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div>
              <p className="font-semibold">{member.name}</p>
              <p className="text-sm break-all">{member.email}</p>
            </div>
            <span className="capitalize">{member.role}</span>
            {canManage &&
              member.id !== profile.id &&
              member.role !== "owner" &&
              (role === "owner" || member.role !== "admin") && (
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Remove workspace access for ${member.email}?`,
                      )
                    )
                      void update(member.email, null);
                  }}
                >
                  Remove access
                </button>
              )}
          </li>
        ))}
      </ul>
      {canManage && (
        <>
          <form
            className="card space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void invite(String(form.get("email")), String(form.get("role")));
            }}
          >
            <h3 className="font-semibold">Invite a teammate</h3>
            <label className="block">
              Invite email
              <input type="email" name="email" required maxLength={254} />
            </label>
            <label className="block">
              Invitation role
              <select name="role">
                <option value="member">Member</option>
                <option value="viewer">Viewer</option>
                {role === "owner" && <option value="admin">Admin</option>}
              </select>
            </label>
            <button className="btn" disabled={busy}>
              Email invitation
            </button>
          </form>
          {invitations.length > 0 && (
            <section className="card space-y-3">
              <h3 className="font-semibold">Pending invitations</h3>
              <ul className="divide-y divide-line">
                {invitations.map((invitation) => (
                  <li
                    key={invitation.email}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div>
                      <p>
                        {invitation.email} · {invitation.role}
                      </p>
                      <p className="text-sm">
                        Expires{" "}
                        <time dateTime={invitation.expiresAt}>
                          {new Date(invitation.expiresAt).toLocaleString()}
                        </time>
                      </p>
                    </div>
                    {(role === "owner" || invitation.role !== "admin") && (
                      <button
                        type="button"
                        className="btn btn-quiet"
                        disabled={busy}
                        onClick={() => void invite(invitation.email, null)}
                      >
                        Revoke invitation
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <form
            className="card space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              void update(String(form.get("email")), String(form.get("role")));
            }}
          >
            <h3 className="font-semibold">Add or update an existing account</h3>
            <label className="block">
              Account email
              <input type="email" name="email" required maxLength={254} />
            </label>
            <label className="block">
              Workspace role
              <select name="role">
                <option value="member">Member</option>
                <option value="viewer">Viewer</option>
                {role === "owner" && <option value="admin">Admin</option>}
              </select>
            </label>
            <button className="btn" disabled={busy}>
              Save access
            </button>
          </form>
          <form
            className="card space-y-3"
            onSubmit={async (event) => {
              event.preventDefault();
              const name = new FormData(event.currentTarget).get("name");
              setBusy(true);
              setError("");
              try {
                const workspace = await api<WorkspaceSummary>(
                  "workspaces",
                  "POST",
                  { name },
                );
                openWorkspace(workspace.id);
              } catch (failure) {
                setError((failure as Error).message);
                setBusy(false);
              }
            }}
          >
            <h3 className="font-semibold">Create a separate workspace</h3>
            <label className="block">
              New workspace name
              <input name="name" required maxLength={200} />
            </label>
            <button className="btn" disabled={busy}>
              Create workspace
            </button>
          </form>
        </>
      )}
    </section>
  );
}
