import { z } from "zod";

const uuidSchema = z.uuid("Invalid identifier.");
const optionalTrimmedStringSchema = z.string().trim().transform((value) => value || undefined);

function requiredText(fieldLabel: string, maxLength: number) {
  return z
    .string({ error: `${fieldLabel} is required.` })
    .trim()
    .min(1, `${fieldLabel} is required.`)
    .max(maxLength, `${fieldLabel} must be ${maxLength} characters or fewer.`);
}

function optionalText(maxLength: number) {
  return optionalTrimmedStringSchema.refine(
    (value) => value === undefined || value.length <= maxLength,
    `Must be ${maxLength} characters or fewer.`,
  );
}

function slugLikeKey(fieldLabel: string, maxLength: number) {
  return z
    .string({ error: `${fieldLabel} is required.` })
    .trim()
    .min(1, `${fieldLabel} is required.`)
    .max(maxLength, `${fieldLabel} must be ${maxLength} characters or fewer.`)
    .regex(/^[a-z0-9-]+$/, `${fieldLabel} must contain only lowercase letters, numbers, and hyphens.`);
}

export const createBotInputSchema = z.object({
  name: requiredText("Bot name", 255),
  roleSummary: requiredText("Role summary", 255),
  description: requiredText("Description", 4000),
});

export const createTopicInputSchema = z.object({
  botId: uuidSchema,
  title: requiredText("Topic title", 255),
  goal: requiredText("Topic goal", 4000),
  constraints: optionalText(4000),
});

export const createTopicRouterInputSchema = z.object({
  title: requiredText("Topic title", 255),
  goal: requiredText("Topic goal", 4000),
  constraints: optionalText(4000),
});

export const updateTopicInputSchema = z.object({
  topicId: uuidSchema,
  title: requiredText("Topic title", 255),
  goal: requiredText("Topic goal", 4000),
  constraints: optionalText(4000),
});

export const updateTopicLifecycleInputSchema = z.object({
  topicId: uuidSchema,
  lifecycleStatus: z.enum(["active", "paused", "complete", "archived"], {
    error: "Lifecycle status must be active, paused, complete, or archived.",
  }),
});

export const addTopicParticipantInputSchema = z.object({
  topicId: uuidSchema,
  email: z
    .string({ error: "Participant email is required." })
    .trim()
    .toLowerCase()
    .min(1, "Participant email is required.")
    .email("Participant email must be a valid email address.")
    .max(255, "Participant email must be 255 characters or fewer."),
  name: optionalText(255),
  role: z.enum(["host", "collaborator", "observer"]).optional(),
  status: optionalText(32),
});

export const updateTopicParticipantInputSchema = z.object({
  topicId: uuidSchema,
  participantId: uuidSchema,
  role: z.enum(["collaborator", "observer"], {
    error: "Participant role must be collaborator or observer.",
  }),
  status: z.enum(["active", "idle"], {
    error: "Participant status must be active or idle.",
  }),
});

export const attachTopicContextInputSchema = z.object({
  topicId: uuidSchema,
  referenceTopicId: uuidSchema.optional(),
  note: optionalText(2000),
});

export const proposeTopicContextInputSchema = z.object({
  topicId: uuidSchema,
  referenceTopicId: uuidSchema.optional(),
  note: optionalText(2000),
});

export const decideTopicContextInputSchema = z.object({
  topicId: uuidSchema,
  contextId: uuidSchema,
  decision: z.enum(["approve", "reject"], {
    error: "Decision must be approve or reject.",
  }),
});

export const postTopicMessageInputSchema = z.object({
  topicId: uuidSchema,
  text: requiredText("Message text", 12000),
  replyToMessageId: uuidSchema.optional(),
  quoteMessageId: uuidSchema.optional(),
});

export const routeInboxMessageInputSchema = z.object({
  text: requiredText("Inbox message", 12000),
});

export const confirmInboxTopicRouteInputSchema = z.object({
  topicId: uuidSchema,
  text: requiredText("Inbox message", 12000),
});

export const createInboxTopicInputSchema = z.object({
  text: requiredText("Inbox message", 12000),
  title: requiredText("Topic title", 255),
});

export const addTopicRoutingAliasInputSchema = z.object({
  topicId: uuidSchema,
  alias: requiredText("Routing alias", 120),
});

export const removeTopicRoutingAliasInputSchema = z.object({
  aliasId: uuidSchema,
  topicId: uuidSchema,
});

export const createTopicApiBodySchema = z.object({
  title: requiredText("Topic title", 255),
  goal: requiredText("Topic goal", 4000),
  constraints: optionalText(4000),
}).strict();

export const setBotSkillEnabledInputSchema = z.object({
  botId: uuidSchema,
  skillKey: slugLikeKey("Skill key", 120),
  nextValue: z.enum(["enabled", "disabled"], {
    error: "Skill state must be enabled or disabled.",
  }),
});

export const addAccessInviteInputSchema = z.object({
  email: z
    .string({ error: "Invite email is required." })
    .trim()
    .toLowerCase()
    .min(1, "Invite email is required.")
    .email("Invite email must be a valid email address.")
    .max(255, "Invite email must be 255 characters or fewer."),
  note: optionalText(1000),
});

export const inviteIdInputSchema = z.object({
  inviteId: uuidSchema,
});

export const taskRunIdInputSchema = z.object({
  taskRunId: uuidSchema,
});

export const taskRunDecisionInputSchema = z.object({
  taskRunId: uuidSchema,
  decision: z.enum(["approve", "reject"], {
    error: "Decision must be approve or reject.",
  }),
});

export const setUserRoleInputSchema = z.object({
  userId: uuidSchema,
  role: z.enum(["member", "admin"], {
    error: "Role must be member or admin.",
  }),
});

export const createBotApiBodySchema = createBotInputSchema.strict();
export const postTopicMessageApiBodySchema = z.object({
  text: requiredText("Message text", 12000),
  replyToMessageId: uuidSchema.optional(),
  quoteMessageId: uuidSchema.optional(),
}).strict();
export const botIdParamSchema = z.object({
  botId: uuidSchema,
});
export const topicIdParamSchema = z.object({
  topicId: uuidSchema,
});

export function getFormDataInput(formData: FormData, key: string) {
  const value = formData.get(key);

  return typeof value === "string" ? value : "";
}

export function parseInputOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);

  if (parsed.success) {
    return parsed.data;
  }

  throw new Error(parsed.error.issues[0]?.message || "Invalid input.");
}

export async function parseJsonBody<T>(request: Request, schema: z.ZodType<T>) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return {
      ok: false as const,
      error: "Request body must be valid JSON.",
      status: 400,
    };
  }

  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message || "Invalid input.",
      status: 400,
    };
  }

  return {
    ok: true as const,
    data: parsed.data,
  };
}
