import { z } from "zod";
export const stageIds = [
  "new",
  "qualified",
  "proposal",
  "negotiation",
  "won",
  "lost",
] as const;
export const stages = stageIds.map((id) => ({
  id,
  name: id[0]!.toUpperCase() + id.slice(1),
}));
export const leadStatuses = [
  "New",
  "Contacted",
  "Qualified",
  "Unqualified",
] as const;
export const leadOrigins = ["manual", "inquiry", "csv"] as const;
export type LeadOrigin = (typeof leadOrigins)[number];
export const leadOriginLabels = {
  manual: "Manually added",
  inquiry: "Website inquiry",
  csv: "CSV import",
  unknown: "Source not recorded",
} as const;
export type LeadTag = { key: string; name: string };
export const leadTagInput = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[^,\r\n]+$/, "Tags cannot contain commas or line breaks");
export const leadTagsInput = z
  .array(leadTagInput)
  .max(20)
  .transform((tags) => [
    ...new Map(tags.map((tag) => [tag.toLowerCase(), tag])).values(),
  ]);
const assigneeId = z.string().trim().min(1).max(200).nullable().optional();
const text = z.string().trim().min(1).max(200);
export const leadInput = z
  .object({
    name: text,
    company: text,
    email: z.email().max(254),
    status: z.enum(leadStatuses),
    origin: z.enum(leadOrigins).optional(),
    tags: leadTagsInput.optional(),
    assigneeId,
    phone: z.string().trim().max(60).optional(),
    value: z.number().finite().min(0).max(1e12),
  })
  .strict();
export const dealInput = z
  .object({
    leadId: z.string().uuid(),
    title: text,
    value: z.number().finite().min(0).max(1e12),
    stageId: z.enum(stageIds),
    probability: z.number().int().min(0).max(100),
    assigneeId,
    expectedCloseDate: z.iso.date().nullable().optional(),
    lossReason: z.string().trim().max(500).nullable().optional(),
  })
  .strict();
export const meetingInput = z.discriminatedUnion("method", [
  z.object({ method: z.literal("phone") }).strict(),
  z
    .object({
      method: z.literal("video"),
      url: z.url({ protocol: /^https$/ }).max(500),
    })
    .strict(),
  z
    .object({
      method: z.literal("in-person"),
      address: z.string().trim().min(1).max(300),
    })
    .strict(),
]);
export type MeetingSetting = z.infer<typeof meetingInput>;
export type MeetingDetails =
  | Exclude<MeetingSetting, { method: "phone" }>
  | { method: "phone"; hasNumber: boolean };

export const settingsInput = z
  .object({
    workspaceName: text,
    onboarded: z.boolean().optional(),
    intakeEnabled: z.boolean().optional(),
    meeting: meetingInput.optional(),
    supportEmail: z.union([z.literal(""), z.email().max(254)]),
    appearance: z.enum(["light", "dark", "system"]),
  })
  .strict();
export type LeadInput = z.infer<typeof leadInput>;
export type DealInput = z.infer<typeof dealInput>;
export type Settings = z.infer<typeof settingsInput>;
export const qualificationInput = z
  .object({
    needs: z.string().trim().min(1).max(1000),
    budget: z.string().trim().min(1).max(120),
    timeline: z.string().trim().min(1).max(200),
  })
  .strict();
export type Qualification = z.infer<typeof qualificationInput>;
export const qualificationQuestions = [
  ["needs", "What do you need help with?"],
  ["budget", "What budget range are you comfortable with?"],
  ["timeline", "When do you want to start or launch?"],
] as const;
export const meetingOutcomes = ["attended", "no-show"] as const;
export const bookingChange = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("cancel"),
      expected: z.iso.datetime(),
      email: z.boolean(),
    })
    .strict(),
  z
    .object({
      action: z.literal("reschedule"),
      expected: z.iso.datetime(),
      startsAt: z.iso.datetime(),
      email: z.boolean(),
    })
    .strict(),
  z
    .object({
      action: z.literal("outcome"),
      expected: z.iso.datetime(),
      outcome: z.enum(meetingOutcomes),
      followUp: z
        .object({
          text: z.string().trim().min(1).max(2000),
          dueDate: z.iso.date(),
        })
        .strict()
        .optional(),
    })
    .strict(),
]);
export type BookingChange = z.infer<typeof bookingChange>;
export type Appointment = {
  outcome?: (typeof meetingOutcomes)[number];
  leadId: string;
  dealId: string | null;
  startsAt: string;
  meeting?: MeetingDetails;
  contactPhone?: string;
};
export type Lead = LeadInput & {
  source?: string;
  inquirySource?: string;
  id: string;
  createdAt: string;
  updatedAt: string;
};
export function leadOrigin(lead: Lead): LeadOrigin | "unknown" {
  return lead.origin ?? (lead.source ? "inquiry" : "unknown");
}

export function leadCampaign(lead: Lead) {
  return lead.source && lead.source !== leadOriginLabels.inquiry
    ? lead.source
    : undefined;
}

export function leadInquiryCampaign(lead: Lead) {
  return lead.inquirySource && lead.inquirySource !== leadOriginLabels.inquiry
    ? lead.inquirySource
    : leadCampaign(lead);
}

export type Deal = DealInput & {
  closedAt?: string | null;
  id: string;
  createdAt: string;
  updatedAt: string;
};
export type AuditEvent = {
  id: string;
  action: string;
  timestamp: string;
  actorId?: string;
};
export const activityInput = z
  .object({
    leadId: z.uuid().optional(),
    dealId: z.uuid().optional(),
    kind: z.enum([
      "note",
      "call",
      "meeting",
      "task",
      "stage",
      "email",
      "qualification",
    ]),
    text: z.string().trim().min(1).max(2000),
    dueDate: z.iso.date().optional(),
    assigneeId,
  })
  .strict()
  .refine(
    (value) => Boolean(value.leadId) !== Boolean(value.dealId),
    "Select one lead or deal",
  )
  .refine(
    (value) => value.kind !== "task" || Boolean(value.dueDate),
    "A task needs a due date",
  )
  .refine(
    (value) => !value.assigneeId || value.kind === "task",
    "Only follow-ups can be assigned",
  );
export type ActivityInput = z.infer<typeof activityInput>;
export type Activity = ActivityInput & {
  id: string;
  createdAt: string;
  completedAt?: string | null;
  qualification?: Qualification;
  actorId?: string;
  completedBy?: string;
};

export function nextDealFollowUps(activities: Activity[]) {
  const next = new Map<string, Activity & { dueDate: string }>();
  for (const activity of activities) {
    const { dealId, dueDate } = activity;
    if (!dealId || !dueDate || activity.kind !== "task" || activity.completedAt)
      continue;
    const current = next.get(dealId);
    if (
      !current ||
      dueDate < current.dueDate ||
      (dueDate === current.dueDate && activity.createdAt < current.createdAt)
    ) {
      next.set(dealId, { ...activity, dueDate });
    }
  }
  return next;
}

export function isDealClosed(deal: Deal) {
  return deal.stageId === "won" || deal.stageId === "lost";
}

export function localDate(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

export type Snapshot = {
  leads: Lead[];
  deals: Deal[];
  settings: Settings;
  events: AuditEvent[];
  activities?: Activity[];
  appointments?: Appointment[];
  tags?: LeadTag[];
};
export const defaultSettings: Settings = {
  workspaceName: "My Workspace",
  supportEmail: "",
  appearance: "system",
};
export const currency = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
export function metrics(deals: Deal[], days: number, now = Date.now()) {
  const recent = deals.filter(
    (d) => Date.parse(d.closedAt ?? d.updatedAt) >= now - days * 86400000,
  );
  const won = recent.filter((d) => d.stageId === "won");
  const closed = recent.filter(
    (d) => d.stageId === "won" || d.stageId === "lost",
  );
  return {
    revenue: won.reduce((sum, d) => sum + d.value, 0),
    open: deals.filter((d) => !["won", "lost"].includes(d.stageId)).length,
    winRate: closed.length ? Math.round((won.length / closed.length) * 100) : 0,
    volume: stages.map((s) => ({
      name: s.name,
      value: deals.filter((d) => d.stageId === s.id).length,
    })),
  };
}

export type AccessRole = "superadmin" | "administrator";
export const defaultWorkspaceId = "00000000-0000-4000-8000-000000000001";
export const workspaceRoles = ["owner", "admin", "member", "viewer"] as const;
export type WorkspaceRole = (typeof workspaceRoles)[number];
export type WorkspaceSummary = {
  id: string;
  name: string;
  role: WorkspaceRole;
};
export type WorkspaceMember = {
  id: string;
  name: string;
  email: string;
  role: WorkspaceRole;
};

export type SessionProfile = {
  workspace?: WorkspaceSummary;
  workspaces?: WorkspaceSummary[];
  members?: WorkspaceMember[];
  id: string;
  name: string;
  email: string;
  role: AccessRole;
};
export type SuperadminUser = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  role: AccessRole | "none";
  activeSessions: number;
  lastActiveAt: string | null;
};
export type SuperadminOverview = {
  generatedAt: string;
  currentUserId: string;
  workspace: { name: string; supportEmail: string; mode: "single-workspace" };
  health: { database: "connected"; authentication: "Better Auth" };
  totals: {
    users: number;
    superadmins: number;
    activeSessions: number;
    leads: number;
    deals: number;
  };
  users: SuperadminUser[];
  userPage: number;
  userPages: number;
  events: AuditEvent[];
};
