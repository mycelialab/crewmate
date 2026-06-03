import {
  boolean,
  integer,
  index,
  jsonb,
  pgEnum,
  pgTable,
  uniqueIndex,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const botSourceTypeEnum = pgEnum("bot_source_type", [
  "starter",
  "installed",
  "custom",
]);

export const botStatusEnum = pgEnum("bot_status", ["active", "archived"]);

export const topicStatusEnum = pgEnum("topic_status", [
  "draft",
  "active",
  "paused",
  "complete",
  "archived",
]);

export const taskStatusEnum = pgEnum("task_status", [
  "queued",
  "running",
  "waiting_confirmation",
  "completed",
  "failed",
  "canceled",
]);

export const runtimeModeEnum = pgEnum("runtime_mode", [
  "foreground",
  "background",
  "delegated",
]);

export const skillOriginEnum = pgEnum("skill_origin", ["builtin", "custom"]);

export const skillCategoryEnum = pgEnum("skill_category", [
  "analysis",
  "writing",
  "research",
  "utility",
]);

export const skillOutputModeEnum = pgEnum("skill_output_mode", [
  "text",
  "structured",
]);

export const skillStatusEnum = pgEnum("skill_status", ["active", "archived"]);
export const accessInviteStatusEnum = pgEnum("access_invite_status", [
  "pending",
  "accepted",
  "revoked",
  "expired",
]);
export const userRoleEnum = pgEnum("user_role", ["member", "admin"]);
export const topicParticipantRoleEnum = pgEnum("topic_participant_role", [
  "host",
  "collaborator",
  "observer",
]);
export const topicContextTypeEnum = pgEnum("topic_context_type", ["topic", "note"]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  externalAuthId: varchar("external_auth_id", { length: 255 }).notNull().unique(),
  email: varchar("email", { length: 255 }).notNull(),
  name: varchar("name", { length: 255 }),
  role: userRoleEnum("role").default("member").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const accessInvites = pgTable("access_invites", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  note: text("note"),
  invitedByUserId: uuid("invited_by_user_id").references(() => users.id, { onDelete: "set null" }),
  acceptedUserId: uuid("accepted_user_id").references(() => users.id, { onDelete: "set null" }),
  clerkInvitationId: varchar("clerk_invitation_id", { length: 255 }),
  clerkInvitationStatus: accessInviteStatusEnum("clerk_invitation_status"),
  clerkInvitationCreatedAt: timestamp("clerk_invitation_created_at", { withTimezone: true }),
  clerkInvitationUpdatedAt: timestamp("clerk_invitation_updated_at", { withTimezone: true }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  lastAuthenticatedAt: timestamp("last_authenticated_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const bots = pgTable("bots", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  sourceType: botSourceTypeEnum("source_type").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  avatarUrl: text("avatar_url"),
  description: text("description").notNull(),
  roleSummary: text("role_summary").notNull(),
  status: botStatusEnum("status").default("active").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const botDefinitions = pgTable("bot_definitions", {
  id: uuid("id").defaultRandom().primaryKey(),
  botId: uuid("bot_id")
    .references(() => bots.id, { onDelete: "cascade" })
    .notNull()
    .unique(),
  identityMd: text("identity_md").notNull(),
  soulMd: text("soul_md").notNull(),
  stylePreset: varchar("style_preset", { length: 120 }),
  behaviorPreset: varchar("behavior_preset", { length: 120 }),
  capabilityFlags: jsonb("capability_flags").notNull().default({}),
  delegationPolicy: jsonb("delegation_policy").notNull().default({}),
  riskPolicy: jsonb("risk_policy").notNull().default({}),
  version: integer("version").default(1).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const topics = pgTable("topics", {
  id: uuid("id").defaultRandom().primaryKey(),
  botId: uuid("bot_id")
    .references(() => bots.id, { onDelete: "cascade" })
    .notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  goal: text("goal").notNull(),
  constraints: text("constraints"),
  lifecycleStatus: topicStatusEnum("lifecycle_status").default("active").notNull(),
  latestMessageAt: timestamp("latest_message_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const messages = pgTable("messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  topicId: uuid("topic_id")
    .references(() => topics.id, { onDelete: "cascade" })
    .notNull(),
  actorType: varchar("actor_type", { length: 20 }).notNull(),
  actorBotId: uuid("actor_bot_id").references(() => bots.id, { onDelete: "set null" }),
  contentMarkdown: text("content_markdown").notNull(),
  messageType: varchar("message_type", { length: 40 }).notNull(),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const taskRuns = pgTable("task_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  topicId: uuid("topic_id")
    .references(() => topics.id, { onDelete: "cascade" })
    .notNull(),
  parentTaskRunId: uuid("parent_task_run_id"),
  initiatingMessageId: uuid("initiating_message_id").references(() => messages.id, {
    onDelete: "set null",
  }),
  botId: uuid("bot_id")
    .references(() => bots.id, { onDelete: "cascade" })
    .notNull(),
  delegatedFromBotId: uuid("delegated_from_bot_id").references(() => bots.id, {
    onDelete: "set null",
  }),
  title: text("title").notNull(),
  status: taskStatusEnum("status").default("queued").notNull(),
  runtimeMode: runtimeModeEnum("runtime_mode").default("foreground").notNull(),
  summary: text("summary"),
  errorMessage: text("error_message"),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }),
});

export const taskEvents = pgTable("task_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  taskRunId: uuid("task_run_id")
    .references(() => taskRuns.id, { onDelete: "cascade" })
    .notNull(),
  eventType: varchar("event_type", { length: 60 }).notNull(),
  payload: jsonb("payload").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const skills = pgTable("skills", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: varchar("key", { length: 120 }).notNull().unique(),
  label: varchar("label", { length: 255 }).notNull(),
  description: text("description").notNull(),
  category: skillCategoryEnum("category").notNull(),
  origin: skillOriginEnum("origin").default("builtin").notNull(),
  outputMode: skillOutputModeEnum("output_mode").default("structured").notNull(),
  inputSchema: jsonb("input_schema").notNull().default({}),
  configSchema: jsonb("config_schema").notNull().default({}),
  status: skillStatusEnum("status").default("active").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const botSkills = pgTable("bot_skills", {
  id: uuid("id").defaultRandom().primaryKey(),
  botId: uuid("bot_id")
    .references(() => bots.id, { onDelete: "cascade" })
    .notNull(),
  skillId: uuid("skill_id")
    .references(() => skills.id, { onDelete: "cascade" })
    .notNull(),
  isEnabled: boolean("is_enabled").default(true).notNull(),
  config: jsonb("config").notNull().default({}),
  sortOrder: integer("sort_order").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("bot_skills_bot_id_skill_id_unique").on(table.botId, table.skillId),
]);

export const topicParticipants = pgTable("topic_participants", {
  id: uuid("id").defaultRandom().primaryKey(),
  topicId: uuid("topic_id")
    .references(() => topics.id, { onDelete: "cascade" })
    .notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  name: varchar("name", { length: 255 }),
  role: topicParticipantRoleEnum("role").default("collaborator").notNull(),
  status: varchar("status", { length: 32 }).default("active").notNull(),
  addedByUserId: uuid("added_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("topic_participants_topic_email_unique").on(table.topicId, table.email),
]);

export const topicContexts = pgTable("topic_contexts", {
  id: uuid("id").defaultRandom().primaryKey(),
  topicId: uuid("topic_id")
    .references(() => topics.id, { onDelete: "cascade" })
    .notNull(),
  referenceTopicId: uuid("reference_topic_id").references(() => topics.id, { onDelete: "set null" }),
  note: text("note"),
  contextType: topicContextTypeEnum("context_type").default("topic").notNull(),
  status: varchar("status", { length: 32 }).default("approved").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const topicRoutingMemories = pgTable("topic_routing_memories", {
  id: uuid("id").defaultRandom().primaryKey(),
  topicId: uuid("topic_id")
    .references(() => topics.id, { onDelete: "cascade" })
    .notNull(),
  phrase: text("phrase").notNull(),
  normalizedPhrase: varchar("normalized_phrase", { length: 512 }).notNull(),
  source: varchar("source", { length: 32 }).default("user_confirmed").notNull(),
  hitCount: integer("hit_count").default(1).notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex("topic_routing_memories_topic_phrase_unique").on(table.topicId, table.normalizedPhrase),
  index("topic_routing_memories_phrase_idx").on(table.normalizedPhrase),
]);
