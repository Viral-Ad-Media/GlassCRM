import { useWorkspace } from "../workspace";

export function AssignmentFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { profile } = useWorkspace();
  if (!profile.members) return null;
  return (
    <label>
      Assignment
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="all">Everyone</option>
        <option value="mine">Assigned to me</option>
        <option value="unassigned">Unassigned</option>
      </select>
    </label>
  );
}

export function matchesAssignment(
  filter: string,
  assigneeId: string | null | undefined,
  userId: string,
  writableMembers: Set<string>,
) {
  if (filter === "mine") return assigneeId === userId;
  if (filter === "unassigned")
    return !assigneeId || !writableMembers.has(assigneeId);
  return true;
}
