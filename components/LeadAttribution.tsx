import {
  leadCampaign,
  leadOrigin,
  leadOriginLabels,
  type Lead,
} from "../shared";

export function LeadAttribution({ lead }: { lead: Lead }) {
  const campaign = leadCampaign(lead);
  return (
    <div className="text-sm">
      <p className="font-medium">{leadOriginLabels[leadOrigin(lead)]}</p>
      {campaign && <p className="break-words">Campaign: {campaign}</p>}
      {lead.inquirySource && lead.inquirySource !== lead.source && (
        <p className="break-words">
          Also submitted an inquiry · {lead.inquirySource}
        </p>
      )}
    </div>
  );
}

export function LeadTags({ tags }: { tags: string[] }) {
  if (!tags.length) return <span className="text-sm">No tags</span>;
  return (
    <ul className="flex flex-wrap gap-1" aria-label="Lead tags">
      {tags.map((tag) => (
        <li
          className="rounded-full border border-line bg-subtle px-2 py-1 text-xs break-words"
          key={tag.toLowerCase()}
        >
          {tag}
        </li>
      ))}
    </ul>
  );
}
