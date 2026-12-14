import type { MeetingDetails } from "../shared";

export function MeetingLocation({
  meeting,
  contactPhone,
}: {
  meeting?: MeetingDetails;
  contactPhone?: string;
}) {
  if (!meeting)
    return <p className="text-sm">Joining details to be arranged.</p>;
  if (meeting.method === "video")
    return (
      <p className="text-sm">
        Video call ·{" "}
        <a
          className="underline"
          href={meeting.url}
          target="_blank"
          rel="noreferrer"
        >
          Join meeting
        </a>
      </p>
    );
  if (meeting.method === "in-person")
    return <p className="text-sm break-words">In person · {meeting.address}</p>;
  if (contactPhone)
    return (
      <p className="text-sm">
        Phone call ·{" "}
        <a className="underline" href={`tel:${contactPhone}`}>
          {contactPhone}
        </a>
      </p>
    );
  return (
    <p className="text-sm">
      {meeting.hasNumber
        ? "Phone call · We’ll call the number you provided."
        : "Phone call · Joining details will be shared by email."}
    </p>
  );
}
