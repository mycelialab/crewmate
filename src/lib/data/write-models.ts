import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { syncInviteFromClerkInvitation } from "@/lib/auth/access-invite-sync";
import { ensureClerkInvitation, reissueClerkInvitation, revokePendingClerkInvitations } from "@/lib/auth/clerk-invitations";
import { getViewerActor, requireAdminAccess, requireSessionIfConfigured, requireWorkspaceAccess } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  accessInvites,
  botDefinitions,
  bots,
  messages,
  taskRuns,
  topics,
  users,
  topicParticipants,
  topicContexts,
  topicRoutingMemories,
} from "@/lib/db/schema";
import {
  bots as mockBots,
  createMockBot,
  createMockMessage,
  createMockTopic,
  type CreateBotInput,
  type CreateMessageInput,
  type CreateTopicInput,
} from "@/lib/mock-data";
import { isMockDataEnabled } from "@/lib/env";
import { createTaskEventRecord } from "@/lib/runtime/task-events";
import { ensureBuiltinSkillsForBot, setBotSkillEnabled } from "@/lib/skills/store";
import { publishTopicMessage } from "@/lib/runtime/topic-pubsub";
import { enqueueTopicTask, retryTaskRun } from "@/lib/runtime/task-executor";

type Actor = {
  externalAuthId: string;
  email: string;
  name?: string | null;
};

export async function createBotRecord(input: CreateBotInput, actor?: Actor) {
  const db = getDb();

  if (!db) {
    if (isMockDataEnabled) {
      return createMockBot(input);
    }

    throw new Error("Database unavailable. Configure DATABASE_URL or enable CREWMATE_ENABLE_MOCK_DATA for local mock mode.");
  }

  const user = await getOrCreateUser(
    actor ?? {
      externalAuthId: "local-dev-user",
      email: "local-dev-user@crewmate.local",
      name: "Local Dev User",
    },
  );
  const slug = slugify(input.name);

  return db.transaction(async (tx) => {
    const [bot] = await tx
      .insert(bots)
      .values({
        userId: user.id,
        sourceType: "custom",
        name: input.name,
        slug,
        description: input.description,
        roleSummary: input.roleSummary,
      })
      .returning();

    await tx.insert(botDefinitions).values({
      botId: bot.id,
      identityMd: `# ${input.name}\n\n${input.roleSummary}`,
      soulMd: `# Working Style\n\n${input.description}`,
      stylePreset: "structured",
      behaviorPreset: "ask-first",
      capabilityFlags: { planning: true, writing: true, research: true },
      delegationPolicy: { allowDelegation: true },
      riskPolicy: { mode: "warn" },
    });

    await ensureBuiltinSkillsForBot(bot.id, tx);

    return bot;
  });
}

export async function createTopicRecord(input: CreateTopicInput) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    if (isMockDataEnabled) {
      return createMockTopic(input);
    }

    throw new Error("Database unavailable. Configure DATABASE_URL or enable CREWMATE_ENABLE_MOCK_DATA for local mock mode.");
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;
  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, input.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Bot not found");
  }

  const [topic] = await db
    .insert(topics)
    .values({
      botId: input.botId,
      title: input.title,
      goal: input.goal,
      constraints: input.constraints,
      lifecycleStatus: "draft",
    })
    .returning();

  const [createdMessage] = await db.insert(messages).values({
    topicId: topic.id,
    actorType: "system",
    contentMarkdown: "Topic created",
    messageType: "status",
    metadata: { note: "Created from the MVP topic form." },
  }).returning();

  await publishTopicMessage(createdMessage);

  return topic;
}

export async function updateTopicRecord(input: {
  topicId: string;
  title: string;
  goal: string;
  constraints?: string;
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable. Configure DATABASE_URL or enable CREWMATE_ENABLE_MOCK_DATA for local mock mode.");
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;
  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, input.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Topic not found");
  }

  const [updatedTopic] = await db
    .update(topics)
    .set({
      title: input.title,
      goal: input.goal,
      constraints: input.constraints ?? null,
      updatedAt: new Date(),
    })
    .where(eq(topics.id, topic.id))
    .returning();

  const changedFields = [
    topic.title !== input.title ? "title" : null,
    topic.goal !== input.goal ? "goal" : null,
    (topic.constraints ?? null) !== (input.constraints ?? null) ? "constraints" : null,
  ].filter((value): value is string => Boolean(value));

  const [systemMessage] = await db
    .insert(messages)
    .values({
      topicId: topic.id,
      actorType: "system",
      contentMarkdown: "Topic brief updated",
      messageType: "status",
      metadata: {
        event: "topic_updated",
        note: changedFields.length ? `Updated ${changedFields.join(", ")}.` : "Topic details refreshed.",
        topicId: topic.id,
      },
    })
    .returning();

  await db
    .update(topics)
    .set({
      latestMessageAt: systemMessage.createdAt,
      updatedAt: systemMessage.createdAt,
    })
    .where(eq(topics.id, topic.id));

  await publishTopicMessage(systemMessage);

  return updatedTopic;
}

export async function updateTopicLifecycleRecord(input: {
  topicId: string;
  lifecycleStatus: "active" | "paused" | "complete" | "archived";
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable. Configure DATABASE_URL or enable CREWMATE_ENABLE_MOCK_DATA for local mock mode.");
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;
  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, input.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Topic not found");
  }

  const [updatedTopic] = await db
    .update(topics)
    .set({
      lifecycleStatus: input.lifecycleStatus,
      updatedAt: new Date(),
    })
    .where(eq(topics.id, topic.id))
    .returning();

  const [systemMessage] = await db
    .insert(messages)
    .values({
      topicId: topic.id,
      actorType: "system",
      contentMarkdown: `Topic marked ${input.lifecycleStatus}.`,
      messageType: "status",
      metadata: {
        event: "topic_lifecycle_changed",
        note: `Lifecycle changed to ${input.lifecycleStatus}.`,
        lifecycleStatus: input.lifecycleStatus,
        topicId: topic.id,
      },
    })
    .returning();

  await db
    .update(topics)
    .set({
      latestMessageAt: systemMessage.createdAt,
      updatedAt: systemMessage.createdAt,
    })
    .where(eq(topics.id, topic.id));

  await publishTopicMessage(systemMessage);

  return updatedTopic;
}

export async function addTopicParticipant(input: {
  topicId: string;
  email: string;
  name?: string;
  role?: "host" | "collaborator" | "observer";
  status?: string;
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable. Configure DATABASE_URL or enable mock mode.");
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, input.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (user && bot && bot.userId !== user.id) {
    throw new Error("Topic not found");
  }

  const normalizedEmail = input.email.trim().toLowerCase();

  const [participant] = await db
    .insert(topicParticipants)
    .values({
      topicId: input.topicId,
      email: normalizedEmail,
      name: input.name ?? null,
      role: input.role ?? "collaborator",
      status: input.status ?? "active",
      addedByUserId: user?.id ?? null,
    })
    .onConflictDoUpdate({
      target: [topicParticipants.topicId, topicParticipants.email],
      set: {
        name: input.name ?? null,
        role: input.role ?? "collaborator",
        status: input.status ?? "active",
        addedByUserId: user?.id ?? null,
      },
    })
    .returning();

  const participantLabel = participant.name || participant.email;
  const [systemMessage] = await db
    .insert(messages)
    .values({
      topicId: input.topicId,
      actorType: "system",
      contentMarkdown: `Invited ${participantLabel} as ${participant.role}.`,
      messageType: "status",
      metadata: {
        event: "participant_invited",
        participantId: participant.id,
        email: participant.email,
        name: participant.name,
        role: participant.role,
        status: participant.status,
      },
    })
    .returning();

  await db
    .update(topics)
    .set({
      latestMessageAt: systemMessage.createdAt,
      updatedAt: systemMessage.createdAt,
    })
    .where(eq(topics.id, input.topicId));

  await publishTopicMessage(systemMessage);

  return participant;
}

export async function attachTopicContext(input: {
  topicId: string;
  referenceTopicId?: string;
  note?: string;
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable. Configure DATABASE_URL or enable mock mode.");
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, input.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (user && bot && bot.userId !== user.id) {
    throw new Error("Topic not found");
  }

  let referenceTopicTitle: string | null = null;

  if (input.referenceTopicId) {
    const referenceTopic = await db.query.topics.findFirst({
      where: eq(topics.id, input.referenceTopicId),
    });

    if (!referenceTopic || (user && referenceTopic.botId !== topic.botId)) {
      throw new Error("Reference topic not found");
    }

    referenceTopicTitle = referenceTopic.title;
  }

  const [context] = await db.insert(topicContexts).values({
    topicId: input.topicId,
    referenceTopicId: input.referenceTopicId ?? null,
    note: input.note ?? null,
    contextType: input.referenceTopicId ? "topic" : "note",
    status: "approved",
  }).returning();

  const contextLabel = input.referenceTopicId
    ? `Attached topic ${input.referenceTopicId.slice(0, 8)}${referenceTopicTitle ? ` (${referenceTopicTitle})` : ""}`
    : "Attached note";
  const [systemMessage] = await db
    .insert(messages)
    .values({
      topicId: input.topicId,
      actorType: "system",
      contentMarkdown: input.note
        ? `${contextLabel}: ${input.note}`
        : contextLabel,
      messageType: "status",
      metadata: {
        event: "context_attached",
        contextId: context.id,
        referenceTopicId: input.referenceTopicId ?? null,
        referenceTopicTitle,
        note: input.note ?? null,
        contextType: input.referenceTopicId ? "topic" : "note",
      },
    })
    .returning();

  await db
    .update(topics)
    .set({
      latestMessageAt: systemMessage.createdAt,
      updatedAt: systemMessage.createdAt,
    })
    .where(eq(topics.id, input.topicId));

  await publishTopicMessage(systemMessage);

  return context;
}

export async function proposeTopicContext(input: {
  topicId: string;
  referenceTopicId?: string;
  note?: string;
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable. Configure DATABASE_URL or enable mock mode.");
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, input.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Topic not found");
  }

  let referenceTopicTitle: string | null = null;

  if (input.referenceTopicId) {
    const referenceTopic = await db.query.topics.findFirst({
      where: eq(topics.id, input.referenceTopicId),
    });

    if (!referenceTopic || (user && referenceTopic.botId !== topic.botId)) {
      throw new Error("Reference topic not found");
    }

    referenceTopicTitle = referenceTopic.title;
  }

  const [context] = await db
    .insert(topicContexts)
    .values({
      topicId: input.topicId,
      referenceTopicId: input.referenceTopicId ?? null,
      note: input.note ?? null,
      contextType: input.referenceTopicId ? "topic" : "note",
      status: "pending",
    })
    .returning();

  const contextLabel = input.referenceTopicId
    ? `Router suggested topic ${input.referenceTopicId.slice(0, 8)}${referenceTopicTitle ? ` (${referenceTopicTitle})` : ""}`
    : "Router suggested note";

  const [systemMessage] = await db
    .insert(messages)
    .values({
      topicId: input.topicId,
      actorType: "system",
      contentMarkdown: input.note ? `${contextLabel}: ${input.note}` : contextLabel,
      messageType: "status",
      metadata: {
        event: "context_proposed",
        contextId: context.id,
        referenceTopicId: input.referenceTopicId ?? null,
        referenceTopicTitle,
        note: input.note ?? null,
        contextType: input.referenceTopicId ? "topic" : "note",
        contextStatus: "pending",
      },
    })
    .returning();

  await db
    .update(topics)
    .set({
      latestMessageAt: systemMessage.createdAt,
      updatedAt: systemMessage.createdAt,
    })
    .where(eq(topics.id, input.topicId));

  await publishTopicMessage(systemMessage);

  return context;
}

export async function decideTopicContextRecord(input: {
  topicId: string;
  contextId: string;
  decision: "approve" | "reject";
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable. Configure DATABASE_URL or enable mock mode.");
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, input.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Topic not found");
  }

  const existingContext = await db.query.topicContexts.findFirst({
    where: eq(topicContexts.id, input.contextId),
  });

  if (!existingContext || existingContext.topicId !== input.topicId) {
    throw new Error("Context proposal not found");
  }

  if (existingContext.status !== "pending") {
    throw new Error("Only pending context proposals can be decided.");
  }

  let referenceTopicTitle: string | null = null;

  if (existingContext.referenceTopicId) {
    const referenceTopic = await db.query.topics.findFirst({
      where: eq(topics.id, existingContext.referenceTopicId),
    });
    referenceTopicTitle = referenceTopic?.title ?? null;
  }

  const nextStatus = input.decision === "approve" ? "approved" : "rejected";

  const [context] = await db
    .update(topicContexts)
    .set({
      status: nextStatus,
    })
    .where(eq(topicContexts.id, input.contextId))
    .returning();

  const [systemMessage] = await db
    .insert(messages)
    .values({
      topicId: input.topicId,
      actorType: "system",
      contentMarkdown:
        input.decision === "approve"
          ? "The router context proposal was accepted."
          : "The router context proposal was rejected.",
      messageType: "status",
      metadata: {
        event: input.decision === "approve" ? "context_attached" : "context_rejected",
        contextId: context.id,
        referenceTopicId: context.referenceTopicId,
        referenceTopicTitle,
        note: context.note ?? null,
        contextType: context.contextType,
        contextStatus: nextStatus,
      },
    })
    .returning();

  await db
    .update(topics)
    .set({
      latestMessageAt: systemMessage.createdAt,
      updatedAt: systemMessage.createdAt,
    })
    .where(eq(topics.id, input.topicId));

  await publishTopicMessage(systemMessage);

  return context;
}

export async function updateTopicParticipantRecord(input: {
  topicId: string;
  participantId: string;
  role: "collaborator" | "observer";
  status: "active" | "idle";
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable. Configure DATABASE_URL or enable mock mode.");
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, input.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Topic not found");
  }

  const existingParticipant = await db.query.topicParticipants.findFirst({
    where: eq(topicParticipants.id, input.participantId),
  });

  if (!existingParticipant || existingParticipant.topicId !== input.topicId) {
    throw new Error("Participant not found");
  }

  const [participant] = await db
    .update(topicParticipants)
    .set({
      role: input.role,
      status: input.status,
    })
    .where(eq(topicParticipants.id, input.participantId))
    .returning();

  const participantLabel = participant.name || participant.email;
  const roleLabel = input.role === "observer" ? "observer" : "participant";
  const statusLabel = input.status === "active" ? "active" : "standing by";

  const [systemMessage] = await db
    .insert(messages)
    .values({
      topicId: input.topicId,
      actorType: "system",
      contentMarkdown: `${participantLabel} is now ${statusLabel} as ${roleLabel}.`,
      messageType: "status",
      metadata: {
        event: "participant_updated",
        participantId: participant.id,
        email: participant.email,
        name: participant.name,
        role: participant.role,
        status: participant.status,
      },
    })
    .returning();

  await db
    .update(topics)
    .set({
      latestMessageAt: systemMessage.createdAt,
      updatedAt: systemMessage.createdAt,
    })
    .where(eq(topics.id, input.topicId));

  await publishTopicMessage(systemMessage);

  return participant;
}

export async function createTopicWithDefaultBot(
  input: Omit<CreateTopicInput, "botId">,
  actor?: Actor,
) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    if (isMockDataEnabled) {
      return createMockTopic({
        title: input.title,
        goal: input.goal,
        constraints: input.constraints,
        botId: mockBots[0]?.id ?? "router",
      });
    }

    throw new Error("Database unavailable. Configure DATABASE_URL or enable CREWMATE_ENABLE_MOCK_DATA for local mock mode.");
  }

  const user = await getOrCreateUser(
    actor ?? {
      externalAuthId: "local-dev-user",
      email: "local-dev-user@crewmate.local",
      name: "Local Dev User",
    },
  );

  const bot = await ensureDefaultRouterBotForUser(user.id);

  return createTopicRecord({
    botId: bot.id,
    title: input.title,
    goal: input.goal,
    constraints: input.constraints,
  });
}

export async function createTopicMessageRecord(input: CreateMessageInput) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    if (isMockDataEnabled) {
      return createMockMessage(input);
    }

    throw new Error("Database unavailable. Configure DATABASE_URL or enable CREWMATE_ENABLE_MOCK_DATA for local mock mode.");
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, input.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Topic not found");
  }

  const [userMessage] = await db
    .insert(messages)
    .values({
      topicId: input.topicId,
      actorType: "user",
      contentMarkdown: input.text,
      messageType: "message",
      metadata: {
        replyToMessageId: input.replyToMessageId ?? null,
        quoteMessageId: input.quoteMessageId ?? null,
      },
    })
    .returning();

  await publishTopicMessage(userMessage);

  await db
    .update(topics)
    .set({
      latestMessageAt: new Date(),
      updatedAt: new Date(),
      lifecycleStatus: topic.lifecycleStatus === "draft" ? "active" : topic.lifecycleStatus,
    })
    .where(eq(topics.id, input.topicId));

  const taskRun = await enqueueTopicTask({
    topicId: input.topicId,
    userMessageId: userMessage.id,
  });

  return {
    userMessage,
    taskRun,
    botReply: null,
  };
}

export async function createTopicSystemMessageRecord(input: {
  topicId: string;
  text: string;
  event?: string;
  note?: string;
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    if (isMockDataEnabled) {
      return null;
    }

    throw new Error("Database unavailable. Configure DATABASE_URL or enable CREWMATE_ENABLE_MOCK_DATA for local mock mode.");
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, input.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Topic not found");
  }

  const [systemMessage] = await db
    .insert(messages)
    .values({
      topicId: input.topicId,
      actorType: "system",
      contentMarkdown: input.text,
      messageType: "status",
      metadata: {
        event: input.event,
        note: input.note,
      },
    })
    .returning();

  await db
    .update(topics)
    .set({
      latestMessageAt: systemMessage.createdAt,
      updatedAt: systemMessage.createdAt,
    })
    .where(eq(topics.id, input.topicId));

  await publishTopicMessage(systemMessage);

  return systemMessage;
}

export async function rememberTopicRoutingPhrase(input: {
  topicId: string;
  phrase: string;
  source?: "user_confirmed" | "manual_alias";
}) {
  await requireWorkspaceAccess();

  const db = getDb();

  if (!db) {
    return null;
  }

  const cleanedPhrase =
    input.source === "manual_alias" ? sanitizeRoutingAlias(input.phrase) : sanitizeRememberedRoutingPhrase(input.phrase);
  const normalizedPhrase = normalizeRoutingPhrase(cleanedPhrase);

  if (!normalizedPhrase || normalizedPhrase.length < 4) {
    return null;
  }

  const now = new Date();
  const [memory] = await db
    .insert(topicRoutingMemories)
    .values({
      topicId: input.topicId,
      phrase: cleanedPhrase,
      normalizedPhrase,
      source: input.source ?? "user_confirmed",
      lastUsedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [topicRoutingMemories.topicId, topicRoutingMemories.normalizedPhrase],
      set: {
        phrase: cleanedPhrase,
        source: input.source ?? "user_confirmed",
        hitCount: sql`${topicRoutingMemories.hitCount} + 1`,
        lastUsedAt: now,
        updatedAt: now,
      },
    })
    .returning();

  return memory;
}

export async function listTopicRoutingMemories(topicIds: string[]) {
  await requireWorkspaceAccess();

  const db = getDb();

  if (!db || !topicIds.length) {
    return [];
  }

  return db
    .select()
    .from(topicRoutingMemories)
    .where(inArray(topicRoutingMemories.topicId, topicIds))
    .orderBy(desc(topicRoutingMemories.hitCount), desc(topicRoutingMemories.lastUsedAt));
}

export async function addTopicRoutingAlias(input: {
  topicId: string;
  alias: string;
}) {
  return rememberTopicRoutingPhrase({
    topicId: input.topicId,
    phrase: sanitizeRoutingAlias(input.alias),
    source: "manual_alias",
  });
}

export async function removeTopicRoutingAlias(input: {
  aliasId: string;
  topicId: string;
}) {
  await requireWorkspaceAccess();

  const db = getDb();

  if (!db) {
    return null;
  }

  const [deleted] = await db
    .delete(topicRoutingMemories)
    .where(and(eq(topicRoutingMemories.id, input.aliasId), eq(topicRoutingMemories.topicId, input.topicId)))
    .returning();

  return deleted ?? null;
}

export async function setBotSkillEnabledRecord(input: {
  botId: string;
  skillKey: string;
  isEnabled: boolean;
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    return null;
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;
  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, input.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Bot not found");
  }

  const updated = await setBotSkillEnabled(input, db);

  if (!updated) {
    throw new Error("Skill attachment not found");
  }

  return updated;
}

export async function addAccessInviteRecord(input: {
  email: string;
  note?: string;
}) {
  await requireAdminAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    return null;
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;
  const normalizedEmail = input.email.trim().toLowerCase();

  const [invite] = await db
    .insert(accessInvites)
    .values({
      email: normalizedEmail,
      note: input.note?.trim() || null,
      invitedByUserId: user?.id ?? null,
    })
    .onConflictDoUpdate({
      target: accessInvites.email,
      set: {
        note: input.note?.trim() || null,
        invitedByUserId: user?.id ?? null,
      },
    })
    .returning();

  const clerkInvitation = await ensureClerkInvitation(normalizedEmail);
  await syncInviteFromClerkInvitation({
    email: normalizedEmail,
    invitation: clerkInvitation,
  });

  return invite;
}

export async function removeAccessInviteRecord(input: {
  inviteId: string;
}) {
  await requireAdminAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    return null;
  }

  const existing = await db.query.accessInvites.findFirst({
    where: eq(accessInvites.id, input.inviteId),
  });

  if (!existing) {
    return null;
  }

  await revokePendingClerkInvitations(existing.email.toLowerCase());

  const [invite] = await db
    .delete(accessInvites)
    .where(eq(accessInvites.id, input.inviteId))
    .returning();

  return invite ?? null;
}

export async function resendAccessInviteRecord(input: {
  inviteId: string;
}) {
  await requireAdminAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    return null;
  }

  const existing = await db.query.accessInvites.findFirst({
    where: eq(accessInvites.id, input.inviteId),
  });

  if (!existing) {
    return null;
  }

  const clerkInvitation = await reissueClerkInvitation(existing.email.toLowerCase());
  await syncInviteFromClerkInvitation({
    email: existing.email.toLowerCase(),
    invitation: clerkInvitation,
  });

  return clerkInvitation;
}

export async function retryTaskRunRecord(input: {
  taskRunId: string;
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    return null;
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;
  const existing = await db.query.taskRuns.findFirst({
    where: eq(taskRuns.id, input.taskRunId),
  });

  if (!existing) {
    throw new Error("Task run not found");
  }

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, existing.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Task run not found");
  }

  return retryTaskRun(input.taskRunId);
}

export async function decideTaskRunRecord(input: {
  taskRunId: string;
  decision: "approve" | "reject";
}) {
  await requireWorkspaceAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    return null;
  }

  const actor = await getViewerActor();
  const user = actor ? await getOrCreateUser(actor) : null;
  const existing = await db.query.taskRuns.findFirst({
    where: eq(taskRuns.id, input.taskRunId),
  });

  if (!existing) {
    throw new Error("Task run not found");
  }

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, existing.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot || (user && bot.userId !== user.id)) {
    throw new Error("Task run not found");
  }

  if (existing.status !== "waiting_confirmation") {
    throw new Error("Only waiting task runs can be approved or rejected.");
  }

  const nextStatus = input.decision === "approve" ? "queued" : "canceled";
  const nextSummary =
    input.decision === "approve"
      ? "Approval received. Task returned to queue."
      : "Approval rejected. Task closed without continuing.";

  const [updatedTask] = await db
    .update(taskRuns)
    .set({
      status: nextStatus,
      summary: nextSummary,
      errorMessage: input.decision === "reject" ? "Rejected during approval review." : null,
      finishedAt: input.decision === "reject" ? new Date() : null,
      lastHeartbeatAt: new Date(),
    })
    .where(eq(taskRuns.id, existing.id))
    .returning();

  const [systemMessage] = await db
    .insert(messages)
    .values({
      topicId: topic.id,
      actorType: "system",
      contentMarkdown:
        input.decision === "approve"
          ? `${bot.name} received approval and re-queued the task.`
          : `${bot.name} had the pending task rejected.`,
      messageType: "status",
      metadata: {
        event: input.decision === "approve" ? "task_approved" : "task_rejected",
        note:
          input.decision === "approve"
            ? "The task can continue through the worker queue."
            : "The pending task was stopped from the topic timeline.",
        taskRunId: existing.id,
      },
    })
    .returning();

  await db
    .update(topics)
    .set({
      latestMessageAt: systemMessage.createdAt,
      updatedAt: systemMessage.createdAt,
    })
    .where(eq(topics.id, topic.id));

  await createTaskEventRecord({
    taskRunId: existing.id,
    eventType: input.decision === "approve" ? "approval_accepted" : "approval_rejected",
    payload: {
      summary: nextSummary,
      actorUserId: user?.id ?? null,
    },
  });

  await publishTopicMessage(systemMessage);

  return updatedTask;
}

export async function setUserRoleRecord(input: {
  userId: string;
  role: "member" | "admin";
}) {
  await requireAdminAccess();
  await requireSessionIfConfigured();

  const db = getDb();

  if (!db) {
    return null;
  }

  const actor = await getViewerActor();

  if (!actor) {
    throw new Error("Missing viewer");
  }

  const actorUser = await db.query.users.findFirst({
    where: eq(users.externalAuthId, actor.externalAuthId),
  });

  if (actorUser?.id === input.userId && input.role !== "admin") {
    throw new Error("You cannot remove your own admin access from the app.");
  }

  const [updated] = await db
    .update(users)
    .set({
      role: input.role,
    })
    .where(eq(users.id, input.userId))
    .returning();

  return updated ?? null;
}

async function getOrCreateUser(actor: Actor) {
  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable");
  }

  const existing = await db.query.users.findFirst({
    where: eq(users.externalAuthId, actor.externalAuthId),
  });

  if (existing) {
    return existing;
  }

  const [created] = await db
    .insert(users)
    .values({
      externalAuthId: actor.externalAuthId,
      email: actor.email,
      name: actor.name || null,
      role: "member",
    })
    .returning();

  return created;
}

async function ensureDefaultRouterBotForUser(userId: string) {
  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable");
  }

  const existingRouter = await db.query.bots.findFirst({
    where: eq(bots.slug, `router-${userId.slice(0, 8)}`),
  });

  if (existingRouter) {
    return existingRouter;
  }

  const [latestBot] = await db
    .select()
    .from(bots)
    .where(eq(bots.userId, userId))
    .orderBy(desc(bots.updatedAt))
    .limit(1);

  if (latestBot) {
    return latestBot;
  }

  const [routerBot] = await db
    .insert(bots)
    .values({
      userId,
      sourceType: "starter",
      name: "Router",
      slug: `router-${userId.slice(0, 8)}`,
      description: "Routes new topics, decides the first handoff, and keeps topic context visible instead of hidden.",
      roleSummary: "Default routing bot for new topics.",
      status: "active",
    })
    .returning();

  await db.insert(botDefinitions).values({
    botId: routerBot.id,
    identityMd: "# Router\n\nDefault routing bot for new topics.",
    soulMd: "# Working Style\n\nStart with the user need, route clearly, and keep context explicit.",
    stylePreset: "structured",
    behaviorPreset: "ask-first",
    capabilityFlags: { planning: true, routing: true, coordination: true },
    delegationPolicy: { allowDelegation: true },
    riskPolicy: { mode: "warn" },
  });

  await ensureBuiltinSkillsForBot(routerBot.id, db);

  return routerBot;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeRoutingPhrase(value: string) {
  return value
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 512);
}

function sanitizeRoutingAlias(value: string) {
  return value.replace(/\s+/g, " ").trim().slice(0, 120);
}

function sanitizeRememberedRoutingPhrase(value: string) {
  return value
    .replace(/^(继续|接着|帮我|请|麻烦|那个|这个)\s*/u, "")
    .replace(/(topic|thread|chat)$/iu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
}
