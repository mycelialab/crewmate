import { desc, eq, inArray, type InferSelectModel } from "drizzle-orm";
import { type ViewerActor } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  bots as botTable,
  messages as messageTable,
  taskEvents as taskEventTable,
  taskRuns as taskRunTable,
  topicContexts as topicContextTable,
  topicRoutingMemories as topicRoutingMemoryTable,
  topicParticipants as topicParticipantsTable,
  topics as topicTable,
  users as userTable,
} from "@/lib/db/schema";
import {
  bots as mockBots,
  getBot,
  getBotTopics,
  getTopic,
  getTopicMessages,
  tasks,
  topics as mockTopics,
} from "@/lib/mock-data";
import { isMockDataEnabled } from "@/lib/env";
import { listBotSkills, listEnabledSkillsForBots } from "@/lib/skills/store";

export type TopicRowStatus = "active" | "running" | "waiting" | "failed" | "done";

export type TopicRow = {
  id: string;
  title: string;
  leadBotId: string;
  leadBotName: string;
  goal: string;
  preview: string;
  lastActivityAt: Date | null;
  status: TopicRowStatus;
  inboxSection: "active" | "paused" | "completed";
  unreadCount: number;
  hasRunningTask: boolean;
};

export type ArtifactTaskCard = {
  id: string;
  title: string;
  status: TopicRowStatus;
  summary: string;
  startedAt: Date | null;
  finishedAt: Date | null;
  updatedLabel?: string;
};

export type ArtifactParticipant = {
  id: string;
  type: "human" | "bot";
  name: string;
  role: "host" | "lead" | "collaborator" | "observer";
  status: "active" | "pending" | "idle";
};

export type TopicArtifacts = {
  taskCards: ArtifactTaskCard[];
  references: string[];
  files: string[];
  routingAliases: Array<{
    id: string;
    label: string;
    hitCount: number;
    lastUsedAt: Date | null;
  }>;
  attachedContext: Array<{
    id: string;
    label: string;
    status?: "pending" | "approved" | "rejected";
    note?: string;
    sourceTopicId?: string;
    sourceTopicTitle?: string;
  }>;
  participants: ArtifactParticipant[];
};

export type AttachableTopicChoice = {
  id: string;
  title: string;
  preview: string;
  lastActivityLabel: string;
};

type BotRow = InferSelectModel<typeof botTable>;
type TaskRunRow = InferSelectModel<typeof taskRunTable>;
type TaskEventRow = InferSelectModel<typeof taskEventTable>;

type TopicDetailWithArtifacts = Awaited<ReturnType<typeof getTopicDetailReadModel>>;

export type TopicInboxShellPayload =
  | {
      source: "database";
      topics: TopicRow[];
      selectedTopic: TopicDetailWithArtifacts | null;
    }
  | {
      source: "mock";
      topics: TopicRow[];
      selectedTopic: TopicDetailWithArtifacts | null;
    };

export async function getHomeReadModel(actor?: ViewerActor | null) {
  const db = getDb();

  if (db) {
    const viewer = await resolveViewerUser(actor);

    if (!viewer) {
      return {
        source: "database",
        installedBots: [],
        recentTopics: [],
        runningTasks: [],
      } as const;
    }

    const [dbBots, dbTopics, dbMessages, dbTasks] = await Promise.all([
      db.select().from(botTable).where(eq(botTable.userId, viewer.id)).orderBy(desc(botTable.updatedAt)).limit(8),
      db.select().from(topicTable).orderBy(desc(topicTable.updatedAt)).limit(32),
      db.select().from(messageTable).orderBy(desc(messageTable.createdAt)).limit(64),
      db
        .select()
        .from(taskRunTable)
        .orderBy(desc(taskRunTable.startedAt), desc(taskRunTable.lastHeartbeatAt))
        .limit(32),
    ]);
    const botIds = dbBots.map((bot) => bot.id);
    const botSkills = await listEnabledSkillsForBots(botIds);
    const scopedTopics = dbTopics.filter((topic) => botIds.includes(topic.botId)).slice(0, 8);
    const topicIds = scopedTopics.map((topic) => topic.id);
    const scopedMessages = dbMessages.filter((message) => topicIds.includes(message.topicId));
    const scopedTasks = dbTasks.filter((task) => topicIds.includes(task.topicId)).slice(0, 8);
    const scopedTaskIds = scopedTasks.map((task) => task.id);
    const dbTaskEvents = scopedTaskIds.length
      ? await db
          .select()
          .from(taskEventTable)
          .where(inArray(taskEventTable.taskRunId, scopedTaskIds))
          .orderBy(desc(taskEventTable.createdAt))
          .limit(64)
      : [];

    return {
      source: "database",
      installedBots: dbBots.map((bot) => ({
        id: bot.id,
        name: bot.name,
        tagline: bot.roleSummary,
        description: bot.description,
        capabilities: getBotSkillLabels(botSkills, bot.id),
        delegationTargets: [],
        topicsCount: scopedTopics.filter((topic) => topic.botId === bot.id).length,
        status: bot.status === "active" ? "active" : "updated",
      })),
      recentTopics: scopedTopics.map((topic) => ({
        id: topic.id,
        botId: topic.botId,
        title: topic.title,
        goal: topic.goal,
        constraints: topic.constraints || "None recorded yet.",
        status: mapTopicStatus(topic.lifecycleStatus),
        lastUpdate: formatRelativeDate(topic.updatedAt),
        lastMessage:
          scopedMessages.find((message) => message.topicId === topic.id)?.contentMarkdown ||
          "No messages yet.",
        references: [],
        files: [],
      })),
      runningTasks: scopedTasks.map((task) => ({
        id: task.id,
        title: task.title,
        sourceBotId: task.botId,
        targetBotId: task.delegatedFromBotId || undefined,
        status: mapTaskStatus(task.status),
        elapsed: formatElapsed(task.startedAt),
        update: getLatestTaskEventText(dbTaskEvents, task.id) || task.summary || "No update yet.",
        topicId: task.topicId,
      })),
    } as const;
  }

  if (isMockDataEnabled) {
    return {
      source: "mock",
      installedBots: mockBots,
      recentTopics: mockTopics,
      runningTasks: tasks,
    } as const;
  }

  return {
    source: "database",
    installedBots: [],
    recentTopics: [],
    runningTasks: [],
  } as const;
}

export async function getTopicInboxShellReadModel(actor?: ViewerActor | null): Promise<TopicInboxShellPayload> {
  const db = getDb();

  if (!db) {
    if (isMockDataEnabled) {
      return {
        source: "mock",
        topics: buildMockTopicRows(),
        selectedTopic: null,
      };
    }

    return {
      source: "database",
      topics: [],
      selectedTopic: null,
    };
  }

  const viewer = await resolveViewerUser(actor);

  if (!viewer) {
    return {
      source: "database",
      topics: [],
      selectedTopic: null,
    };
  }

  const dbBots = await db
    .select()
    .from(botTable)
    .where(eq(botTable.userId, viewer.id))
    .orderBy(desc(botTable.updatedAt));
  const botIds = dbBots.map((bot) => bot.id);

  if (!botIds.length) {
    return {
      source: "database",
      topics: [],
      selectedTopic: null,
    };
  }

  const dbTopics = await db
    .select()
    .from(topicTable)
    .where(inArray(topicTable.botId, botIds))
    .orderBy(desc(topicTable.updatedAt))
    .limit(40);

  const topicIds = dbTopics.map((topic) => topic.id);
  const [dbMessages, dbTasks] = await Promise.all([
    topicIds.length
      ? db
          .select()
          .from(messageTable)
          .where(inArray(messageTable.topicId, topicIds))
          .orderBy(desc(messageTable.createdAt))
      : [],
    topicIds.length
      ? db
          .select()
          .from(taskRunTable)
          .where(inArray(taskRunTable.topicId, topicIds))
          .orderBy(desc(taskRunTable.startedAt))
      : [],
  ]);

  const messagesByTopic = new Map<string, typeof dbMessages[number]>();
  dbMessages.forEach((message) => {
    if (!messagesByTopic.has(message.topicId)) {
      messagesByTopic.set(message.topicId, message);
    }
  });

  const tasksByTopic = new Map<string, typeof dbTasks>();
  dbTasks.forEach((task) => {
    const bucket = tasksByTopic.get(task.topicId) ?? [];
    bucket.push(task);
    tasksByTopic.set(task.topicId, bucket);
  });

  const botsById = new Map(dbBots.map((bot) => [bot.id, bot]));

  const topics = dbTopics.map((topic) => {
    const key = topic.id;
    const bot = botsById.get(topic.botId);
    const latestMessage = messagesByTopic.get(key);
    const topicTasks = tasksByTopic.get(key) ?? [];
    const preview = latestMessage
      ? latestMessage.contentMarkdown
      : topicTasks[0]?.summary || "No activity yet.";
    const lastActivity = latestMessage?.createdAt ?? topic.updatedAt;
    const hasRunningTask = topicTasks.some((task) =>
      ["running", "waiting_confirmation", "queued"].includes(task.status),
    );

    return {
      id: topic.id,
      title: topic.title,
      goal: topic.goal,
      leadBotId: topic.botId,
      leadBotName: bot?.name ?? "Unknown bot",
      preview,
      lastActivityAt: lastActivity,
      status: deriveTopicRowStatus(topic.lifecycleStatus, topicTasks),
      inboxSection: deriveInboxSection(topic.lifecycleStatus),
      unreadCount: 0,
      hasRunningTask,
    } satisfies TopicRow;
  });

  return {
    source: "database",
    topics,
    selectedTopic: null,
  };
}

export async function listBotsReadModel(actor?: ViewerActor | null) {
  const db = getDb();

  if (db) {
    const viewer = await resolveViewerUser(actor);

    if (!viewer) {
      return {
        source: "database",
        bots: [],
      } as const;
    }

    const [dbBots, dbTopics] = await Promise.all([
      db.select().from(botTable).where(eq(botTable.userId, viewer.id)).orderBy(desc(botTable.updatedAt)),
      db.select().from(topicTable).orderBy(desc(topicTable.updatedAt)),
    ]);
    const botIds = dbBots.map((bot) => bot.id);
    const botSkills = await listEnabledSkillsForBots(botIds);
    const scopedTopics = dbTopics.filter((topic) => botIds.includes(topic.botId));

    return {
      source: "database",
      bots: dbBots.map((bot) => ({
        id: bot.id,
        name: bot.name,
        tagline: bot.roleSummary,
        description: bot.description,
        capabilities: getBotSkillLabels(botSkills, bot.id),
        delegationTargets: [],
        topicsCount: scopedTopics.filter((topic) => topic.botId === bot.id).length,
        status: bot.status === "active" ? "active" : "updated",
      })),
    } as const;
  }

  if (isMockDataEnabled) {
    return {
      source: "mock",
      bots: mockBots,
    } as const;
  }

  return {
    source: "database",
    bots: [],
  } as const;
}

export async function getBotDetailReadModel(botId: string, actor?: ViewerActor | null) {
  const db = getDb();

  if (db) {
    const viewer = await resolveViewerUser(actor);

    if (!viewer) {
      return null;
    }

    const bot = await db.query.bots.findFirst({
      where: eq(botTable.id, botId),
    });

    if (!bot || bot.userId !== viewer.id) {
      return null;
    }

    const botTopics = await db
      .select()
      .from(topicTable)
      .where(eq(topicTable.botId, bot.id))
      .orderBy(desc(topicTable.updatedAt));

    const botSkills = await listBotSkills(bot.id);
    const enabledSkills = botSkills.filter((skill) => skill.isEnabled);

    return {
      source: "database",
      bot: {
        id: bot.id,
        name: bot.name,
        tagline: bot.roleSummary,
        description: bot.description,
        capabilities: getBotSkillLabels(enabledSkills, bot.id),
        delegationTargets: [],
        topicsCount: botTopics.length,
        status: bot.status === "active" ? "active" : "updated",
      },
      skills: botSkills.map((skill) => ({
        isEnabled: skill.isEnabled,
        key: skill.key,
        label: skill.label,
        description: skill.description,
        category: skill.definition.category,
        origin: skill.definition.origin,
        outputMode: skill.definition.outputMode,
        status: skill.definition.status,
      })),
      topics: botTopics.map((topic) => ({
        id: topic.id,
        botId: topic.botId,
        title: topic.title,
        goal: topic.goal,
        constraints: topic.constraints || "None recorded yet.",
        status: mapTopicStatus(topic.lifecycleStatus),
        lastUpdate: formatRelativeDate(topic.updatedAt),
        lastMessage: "Open topic to continue.",
        references: [],
        files: [],
      })),
    } as const;
  }

  if (!isMockDataEnabled) {
    return null;
  }

  const bot = getBot(botId);

  if (!bot) {
    return null;
  }

  return {
    source: "mock",
    bot,
    skills: bot.capabilities.map((capability, index) => ({
      isEnabled: true,
      key: capability.toLowerCase().replaceAll(/\s+/g, "-"),
      label: capability,
      description: `${capability} support is available for this starter bot.`,
      category: "utility" as const,
      origin: "builtin" as const,
      outputMode: "text" as const,
      status: "active" as const,
      sortOrder: index,
    })),
    topics: getBotTopics(bot.id),
  } as const;
}

export async function getTopicDetailReadModel(topicId: string, actor?: ViewerActor | null) {
  const db = getDb();

  if (db) {
    const viewer = await resolveViewerUser(actor);

    if (!viewer) {
      return null;
    }

    const topic = await db.query.topics.findFirst({
      where: eq(topicTable.id, topicId),
    });

    if (!topic) {
      return null;
    }

    const bot = await db.query.bots.findFirst({
      where: eq(botTable.id, topic.botId),
    });

    if (!bot || bot.userId !== viewer.id) {
      return null;
    }

    const [siblingTopics, dbMessages, dbTasks] = await Promise.all([
      db.select().from(topicTable).where(eq(topicTable.botId, bot.id)).orderBy(desc(topicTable.updatedAt)),
      db.select().from(messageTable).where(eq(messageTable.topicId, topic.id)).orderBy(messageTable.createdAt),
      db.select().from(taskRunTable).where(eq(taskRunTable.topicId, topic.id)).orderBy(desc(taskRunTable.startedAt)),
    ]);
    const enabledSkills = await listEnabledSkillsForBots([bot.id]);
    const taskIds = dbTasks.map((task) => task.id);
    const dbEvents = taskIds.length
      ? await db
          .select()
          .from(taskEventTable)
          .where(inArray(taskEventTable.taskRunId, taskIds))
          .orderBy(desc(taskEventTable.createdAt))
      : [];
    const eventsByTask = new Map<string, typeof dbEvents[number][]>();
    dbEvents.forEach((event) => {
      const bucket = eventsByTask.get(event.taskRunId) ?? [];
      bucket.push(event);
      eventsByTask.set(event.taskRunId, bucket);
    });

    const [participantRows, contextRows] = await Promise.all([
      db
        .select()
        .from(topicParticipantsTable)
        .where(eq(topicParticipantsTable.topicId, topic.id))
        .orderBy(desc(topicParticipantsTable.createdAt)),
      db
        .select()
        .from(topicContextTable)
        .where(eq(topicContextTable.topicId, topic.id))
        .orderBy(desc(topicContextTable.createdAt)),
    ]);

    const referenceTopicIds = Array.from(
      new Set(contextRows.map((context) => context.referenceTopicId).filter((value): value is string => Boolean(value))),
    );
    const referencedTopics = referenceTopicIds.length
      ? await db
          .select({
            id: topicTable.id,
            title: topicTable.title,
          })
          .from(topicTable)
          .where(inArray(topicTable.id, referenceTopicIds))
      : [];
    const routingAliases = await db
      .select()
      .from(topicRoutingMemoryTable)
      .where(eq(topicRoutingMemoryTable.topicId, topic.id));

    const artifacts = buildTopicArtifacts(
      viewer,
      bot,
      dbTasks,
      eventsByTask,
      participantRows,
      contextRows,
      routingAliases,
      new Map(referencedTopics.map((item) => [item.id, { title: item.title }])),
    );

    return {
      source: "database",
      bot: {
        id: bot.id,
        name: bot.name,
        tagline: bot.roleSummary,
        description: bot.description,
        capabilities: getBotSkillLabels(enabledSkills, bot.id),
        delegationTargets: [],
        topicsCount: siblingTopics.length,
        status: bot.status === "active" ? "active" : "updated",
      },
      topic: {
        id: topic.id,
        botId: topic.botId,
        title: topic.title,
        goal: topic.goal,
        constraints: topic.constraints || "None recorded yet.",
        lifecycleStatus: topic.lifecycleStatus,
        status: mapTopicStatus(topic.lifecycleStatus),
        lastUpdate: formatRelativeDate(topic.updatedAt),
        lastMessage:
          dbMessages[dbMessages.length - 1]?.contentMarkdown || "No messages yet.",
        references: [],
        files: [],
      },
      attachableTopics: siblingTopics
        .filter((item) => item.id !== topic.id)
        .map((item) => ({
          id: item.id,
          title: item.title,
          leadBotName: bot.name,
          preview: item.goal,
          lastActivityLabel: formatRelativeDate(item.updatedAt),
        })),
      siblingTopics: siblingTopics.map((item) => ({
        id: item.id,
        botId: item.botId,
        title: item.title,
        goal: item.goal,
        constraints: item.constraints || "None recorded yet.",
        status: mapTopicStatus(item.lifecycleStatus),
        lastUpdate: formatRelativeDate(item.updatedAt),
        lastMessage: "Open topic to continue.",
        references: [],
        files: [],
      })),
      messages: dbMessages.map((message) => {
        const metadata = typeof message.metadata === "object" && message.metadata ? message.metadata : null;

        if (message.actorType === "system") {
          return {
            id: message.id,
            topicId: message.topicId,
            kind: "system" as const,
            text: message.contentMarkdown,
            meta: metadata && "note" in metadata ? String(metadata.note) : undefined,
            event: metadata && "event" in metadata ? String(metadata.event) : undefined,
            referenceTopicId:
              metadata && "referenceTopicId" in metadata && typeof metadata.referenceTopicId === "string"
                ? metadata.referenceTopicId
                : undefined,
            referenceTopicTitle:
              metadata && "referenceTopicTitle" in metadata && typeof metadata.referenceTopicTitle === "string"
                ? metadata.referenceTopicTitle
                : undefined,
            contextType:
              metadata && "contextType" in metadata && typeof metadata.contextType === "string"
                ? metadata.contextType
                : undefined,
            contextStatus:
              metadata && "contextStatus" in metadata && typeof metadata.contextStatus === "string"
                ? metadata.contextStatus
                : undefined,
          };
        }

        return {
          id: message.id,
          topicId: message.topicId,
          kind: message.actorType === "bot" ? ("bot" as const) : ("user" as const),
          actor: message.actorType === "bot" ? bot.name : "User",
          text: message.contentMarkdown,
          replyToMessageId:
            metadata && "replyToMessageId" in metadata && typeof metadata.replyToMessageId === "string"
              ? metadata.replyToMessageId
              : undefined,
          quoteMessageId:
            metadata && "quoteMessageId" in metadata && typeof metadata.quoteMessageId === "string"
              ? metadata.quoteMessageId
              : undefined,
        };
      }),
      taskRuns: dbTasks.map((task) => {
        const taskEvents = eventsByTask.get(task.id) ?? [];

        return {
          id: task.id,
          title: task.title,
          sourceBotId: task.botId,
          targetBotId: task.delegatedFromBotId || undefined,
          status: mapTaskStatus(task.status),
          elapsed: formatElapsed(task.startedAt),
          update: getLatestTaskEventText(taskEvents, task.id) || task.summary || "No update yet.",
          topicId: task.topicId,
          toolEventCount: taskEvents.filter((event) => isToolEventType(event.eventType)).length,
          toolFailureCount: taskEvents.filter((event) => event.eventType === "tool_call_failed").length,
          toolNames: [
            ...new Set(
              taskEvents.flatMap((event) =>
                event.payload && typeof event.payload === "object" && "toolName" in event.payload && typeof event.payload.toolName === "string"
                  ? [event.payload.toolName]
                  : [],
              ),
            ),
          ],
          events: taskEvents
            .slice(0, 4)
            .map((event) => ({
              id: event.id,
              type: event.eventType,
              createdAt: formatRelativeDate(event.createdAt),
              summary: summarizeTaskEvent(event),
              isToolEvent: isToolEventType(event.eventType),
              toolName:
                event.payload && typeof event.payload === "object" && "toolName" in event.payload && typeof event.payload.toolName === "string"
                  ? event.payload.toolName
                  : null,
          })),
        };
      }),
      artifacts,
    } as const;
  }

  if (!isMockDataEnabled) {
    return null;
  }

  const topic = getTopic(topicId);

  if (!topic) {
    return null;
  }

  const bot = getBot(topic.botId);

  if (!bot) {
    return null;
  }

  return {
    source: "mock",
    bot,
    topic: {
      ...topic,
      lifecycleStatus:
        topic.status === "done"
          ? "complete"
          : topic.status === "paused"
            ? "paused"
            : "active",
    },
    attachableTopics: getBotTopics(bot.id)
      .filter((item) => item.id !== topic.id)
      .map((item) => ({
        id: item.id,
        title: item.title,
        leadBotName: bot.name,
        preview: item.goal,
        lastActivityLabel: item.lastUpdate ?? "Recently",
      })),
    siblingTopics: getBotTopics(bot.id),
    messages: getTopicMessages(topic.id),
    taskRuns: tasks.filter((task) => task.topicId === topic.id),
    artifacts: buildMockTopicArtifacts(bot),
  } as const;
}

export async function getActivityReadModel(
  actor?: ViewerActor | null,
  filters?: {
    query?: string;
    status?: string;
    tool?: string;
    failuresOnly?: boolean;
  },
) {
  const db = getDb();

  if (db) {
    const viewer = await resolveViewerUser(actor);

    if (!viewer) {
      return {
        source: "database",
        tasks: [],
      } as const;
    }

    const dbBots = await db
      .select()
      .from(botTable)
      .where(eq(botTable.userId, viewer.id))
      .orderBy(desc(botTable.updatedAt));
    const botIds = dbBots.map((bot) => bot.id);

    if (!botIds.length) {
      return {
        source: "database",
        tasks: [],
      } as const;
    }

    const dbTopics = await db
      .select()
      .from(topicTable)
      .where(inArray(topicTable.botId, botIds))
      .orderBy(desc(topicTable.updatedAt));
    const topicIds = dbTopics.map((topic) => topic.id);
    const dbTasks = topicIds.length
      ? await db
          .select()
          .from(taskRunTable)
          .where(inArray(taskRunTable.topicId, topicIds))
          .orderBy(desc(taskRunTable.startedAt), desc(taskRunTable.lastHeartbeatAt))
          .limit(40)
      : [];
    const taskIds = dbTasks.map((task) => task.id);
    const dbEvents = taskIds.length
      ? await db
          .select()
          .from(taskEventTable)
          .where(inArray(taskEventTable.taskRunId, taskIds))
          .orderBy(desc(taskEventTable.createdAt))
          .limit(240)
      : [];

    const filteredTasks = dbTasks.map((task) => {
      const taskEvents = dbEvents.filter((event) => event.taskRunId === task.id);
      const toolEventCount = taskEvents.filter((event) => isToolEventType(event.eventType)).length;
      const toolFailureCount = taskEvents.filter((event) => event.eventType === "tool_call_failed").length;
      const providerMetadata = getTaskProviderMetadata(taskEvents);
      const toolNames = [
        ...new Set(
          taskEvents.flatMap((event) =>
            event.payload && typeof event.payload === "object" && "toolName" in event.payload && typeof event.payload.toolName === "string"
              ? [event.payload.toolName]
              : [],
          ),
        ),
      ];

      return {
        id: task.id,
        title: task.title,
        sourceBotId: task.botId,
        targetBotId: task.delegatedFromBotId || undefined,
        status: mapTaskStatus(task.status),
        elapsed: formatElapsed(task.startedAt),
        update: getLatestTaskEventText(taskEvents, task.id) || task.summary || "No update yet.",
        topicId: task.topicId,
        canRetry: task.status === "failed" && Boolean(task.initiatingMessageId),
        toolEventCount,
        toolFailureCount,
        toolNames,
        failureKind: getTaskFailureKind(task, taskEvents),
        failureSummary: getTaskFailureSummary(task, taskEvents),
        providerSource: providerMetadata.provider,
        providerApi: providerMetadata.api,
        model: providerMetadata.model,
        events: taskEvents.slice(0, 5).map((event) => ({
          id: event.id,
          type: event.eventType,
          createdAt: formatRelativeDate(event.createdAt),
          summary: summarizeTaskEvent(event),
          isToolEvent: isToolEventType(event.eventType),
          argumentSummary: getTaskEventArgumentSummary(event),
        })),
      };
    }).filter((task) => matchesActivityFilters(task, filters));

    return {
      source: "database",
      tasks: filteredTasks,
    } as const;
  }

  if (isMockDataEnabled) {
    return {
      source: "mock",
      tasks: tasks
        .map((task) => ({
          ...task,
          canRetry: false,
          toolEventCount: 0,
          toolFailureCount: 0,
          toolNames: [],
          failureKind: null,
          failureSummary: null,
          providerSource: null,
          providerApi: null,
          model: null,
          events: [],
        }))
        .filter((task) => matchesActivityFilters(task, filters)),
    } as const;
  }

  return {
    source: "database",
    tasks: [],
  } as const;
}

export async function getTaskRunDetailReadModel(taskRunId: string, actor?: ViewerActor | null) {
  const db = getDb();

  if (db) {
    const viewer = await resolveViewerUser(actor);

    if (!viewer) {
      return null;
    }

    const task = await db.query.taskRuns.findFirst({
      where: eq(taskRunTable.id, taskRunId),
    });

    if (!task) {
      return null;
    }

    const topic = await db.query.topics.findFirst({
      where: eq(topicTable.id, task.topicId),
    });

    if (!topic) {
      return null;
    }

    const [leadBot, sourceBot, targetBot, events] = await Promise.all([
      db.query.bots.findFirst({ where: eq(botTable.id, topic.botId) }),
      db.query.bots.findFirst({ where: eq(botTable.id, task.botId) }),
      task.delegatedFromBotId ? db.query.bots.findFirst({ where: eq(botTable.id, task.delegatedFromBotId) }) : null,
      db
        .select()
        .from(taskEventTable)
        .where(eq(taskEventTable.taskRunId, task.id))
        .orderBy(desc(taskEventTable.createdAt)),
    ]);

    if (!leadBot || leadBot.userId !== viewer.id) {
      return null;
    }

    const toolEventCount = events.filter((event) => isToolEventType(event.eventType)).length;
    const toolFailureCount = events.filter((event) => event.eventType === "tool_call_failed").length;
    const providerMetadata = getTaskProviderMetadata(events);
    const toolNames = [
      ...new Set(
        events.flatMap((event) =>
          event.payload && typeof event.payload === "object" && "toolName" in event.payload && typeof event.payload.toolName === "string"
            ? [event.payload.toolName]
            : [],
        ),
      ),
    ];

    return {
      source: "database" as const,
      task: {
        id: task.id,
        title: task.title,
        status: mapTaskStatus(task.status),
        rawStatus: task.status,
        runtimeMode: task.runtimeMode,
        elapsed: formatElapsed(task.startedAt),
        update: getLatestTaskEventText(events, task.id) || task.summary || "No update yet.",
        summary: task.summary || null,
        errorMessage: task.errorMessage || null,
        failureKind: getTaskFailureKind(task, events),
        failureSummary: getTaskFailureSummary(task, events),
        toolEventCount,
        toolFailureCount,
        toolNames,
        providerSource: providerMetadata.provider,
        providerApi: providerMetadata.api,
        model: providerMetadata.model,
        canRetry: task.status === "failed" && Boolean(task.initiatingMessageId),
        canDecide: task.status === "waiting_confirmation",
        initiatingMessageId: task.initiatingMessageId,
        startedAt: task.startedAt,
        finishedAt: task.finishedAt,
        lastHeartbeatAt: task.lastHeartbeatAt,
        topicId: topic.id,
        topicTitle: topic.title,
        leadBotName: leadBot.name,
        sourceBotName: sourceBot?.name || leadBot.name,
        targetBotName: targetBot?.name || null,
        events: events.map((event) => ({
          id: event.id,
          type: event.eventType,
          createdAt: formatRelativeDate(event.createdAt),
          createdAtExact: formatExactDate(event.createdAt),
          summary: summarizeTaskEvent(event),
          isToolEvent: isToolEventType(event.eventType),
          argumentSummary: getTaskEventArgumentSummary(event),
        })),
      },
    };
  }

  if (isMockDataEnabled) {
    const task = tasks.find((entry) => entry.id === taskRunId);

    if (!task) {
      return null;
    }

    const topic = task.topicId ? getTopic(task.topicId) : null;
    const sourceBot = getBot(task.sourceBotId);
    const targetBot = task.targetBotId ? getBot(task.targetBotId) : null;
    const leadBot = topic ? getBot(topic.botId) : null;

    return {
      source: "mock" as const,
      task: {
        id: task.id,
        title: task.title,
        status: task.status,
        rawStatus: task.status,
        runtimeMode: "foreground",
        elapsed: task.elapsed,
        update: task.update,
        summary: task.update,
        errorMessage: null,
        failureKind: null,
        failureSummary: null,
        toolEventCount: 0,
        toolFailureCount: 0,
        toolNames: [],
        providerSource: null,
        providerApi: null,
        model: null,
        canRetry: false,
        canDecide: task.status === "waiting",
        initiatingMessageId: null,
        startedAt: null,
        finishedAt: null,
        lastHeartbeatAt: null,
        topicId: task.topicId,
        topicTitle: topic?.title || "Unknown topic",
        leadBotName: leadBot?.name || "Crewmate Bot",
        sourceBotName: sourceBot?.name || leadBot?.name || "Crewmate Bot",
        targetBotName: targetBot?.name || null,
        events: [],
      },
    };
  }

  return null;
}

async function resolveViewerUser(actor?: ViewerActor | null) {
  const db = getDb();

  if (!db || !actor) {
    return null;
  }

  try {
    return await db.query.users.findFirst({
      where: eq(userTable.externalAuthId, actor.externalAuthId),
    });
  } catch (error) {
    if (isMissingUserRoleColumnError(error)) {
      return null;
    }

    throw error;
  }
}

function isMissingUserRoleColumnError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const cause =
    "cause" in error && error.cause && typeof error.cause === "object"
      ? error.cause
      : error;

  return "code" in cause && cause.code === "42703";
}

function mapTopicStatus(
  status: "draft" | "active" | "paused" | "complete" | "archived",
) {
  if (status === "complete") {
    return "done" as const;
  }

  if (status === "archived") {
    return "paused" as const;
  }

  return status;
}

function mapTaskStatus(
  status:
    | "queued"
    | "running"
    | "waiting_confirmation"
    | "completed"
    | "failed"
    | "canceled",
) {
  if (status === "waiting_confirmation") {
    return "waiting" as const;
  }

  if (status === "completed") {
    return "done" as const;
  }

  if (status === "failed" || status === "canceled") {
    return "failed" as const;
  }

  if (status === "queued") {
    return "waiting" as const;
  }

  return "running" as const;
}

function deriveTopicRowStatus(
  lifecycleStatus: "draft" | "active" | "paused" | "complete" | "archived",
  tasks: TaskRunRow[],
): TopicRowStatus {
  if (tasks.some((task) => ["running", "waiting_confirmation", "queued"].includes(task.status))) {
    return "running";
  }

  if (tasks.some((task) => ["failed", "canceled"].includes(task.status))) {
    return "failed";
  }

  const topicStatus = mapTopicStatus(lifecycleStatus);

  if (topicStatus === "done") {
    return "done";
  }

  if (topicStatus === "draft") {
    return "active";
  }

  if (topicStatus === "paused") {
    return "waiting";
  }

  return topicStatus;
}

function deriveInboxSection(lifecycleStatus: "draft" | "active" | "paused" | "complete" | "archived") {
  if (lifecycleStatus === "complete") {
    return "completed" as const;
  }

  if (lifecycleStatus === "paused" || lifecycleStatus === "archived") {
    return "paused" as const;
  }

  return "active" as const;
}

function buildTopicArtifacts(
  viewer: {
    externalAuthId: string;
    email: string;
    name: string | null;
  },
  bot: BotRow,
  tasks: TaskRunRow[],
  eventsByTask: Map<string, TaskEventRow[]>,
  participants: InferSelectModel<typeof topicParticipantsTable>[],
  contexts: InferSelectModel<typeof topicContextTable>[],
  routingAliases: Array<InferSelectModel<typeof topicRoutingMemoryTable>>,
  referencedTopicsById?: Map<string, { title: string }>,
): TopicArtifacts {
  const taskCards: ArtifactTaskCard[] = tasks.map((task) => {
    const taskEvents = eventsByTask.get(task.id) ?? [];
    return {
      id: task.id,
      title: task.title,
      status: mapTaskStatus(task.status),
      summary:
        getLatestTaskEventText(taskEvents, task.id) ||
        task.summary ||
        "Task created",
      startedAt: task.startedAt,
      finishedAt: task.finishedAt,
    };
  });

  return {
    taskCards,
    references: [],
    files: [],
    routingAliases: routingAliases
      .filter((alias) => alias.source === "manual_alias")
      .sort((left, right) => {
        if (right.hitCount !== left.hitCount) {
          return right.hitCount - left.hitCount;
        }

        const rightTimestamp = right.lastUsedAt?.getTime() ?? 0;
        const leftTimestamp = left.lastUsedAt?.getTime() ?? 0;
        if (rightTimestamp !== leftTimestamp) {
          return rightTimestamp - leftTimestamp;
        }

        return left.phrase.localeCompare(right.phrase);
      })
      .map((alias) => ({
        id: alias.id,
        label: alias.phrase,
        hitCount: alias.hitCount,
        lastUsedAt: alias.lastUsedAt,
      })),
    attachedContext: contexts.map((context) => ({
      id: context.id,
      label: context.referenceTopicId
        ? `Attached topic ${context.referenceTopicId.slice(0, 8)}`
        : "Attached note",
      status:
        context.status === "pending" || context.status === "rejected"
          ? context.status
          : ("approved" as const),
      note: context.note ?? undefined,
      sourceTopicId: context.referenceTopicId ?? undefined,
      sourceTopicTitle: context.referenceTopicId
        ? referencedTopicsById?.get(context.referenceTopicId)?.title
        : undefined,
    })),
    participants: [
      ...participants.map((participant) => ({
        id: participant.id,
        type: "human" as const,
        name: participant.name || participant.email,
        status:
          participant.status === "active"
            ? ("active" as const)
            : participant.status === "pending"
              ? ("pending" as const)
              : ("idle" as const),
        role:
          participant.role === "host"
            ? ("host" as const)
            : participant.role === "observer"
              ? ("observer" as const)
              : ("collaborator" as const),
      })),
      {
        id: viewer.externalAuthId,
        type: "human",
        name: viewer.name || viewer.email,
        role: "host",
        status: "active",
      },
      {
        id: bot.id,
        type: "bot",
        name: bot.name,
        role: "lead",
        status: tasks.some((task) => ["running", "queued", "waiting_confirmation"].includes(task.status))
          ? "active"
          : "idle",
      },
    ],
  };
}

function buildMockTopicArtifacts(bot: (typeof mockBots)[number]): TopicArtifacts {
  return {
    taskCards: [],
    references: [],
    files: [],
    routingAliases: [],
    attachedContext: [
      {
        id: "mock-context",
        label: "Attached research thread",
        note: "Mock context for demo",
        sourceTopicId: bot.id,
      },
    ],
    participants: [
      {
        id: "local-mock-user",
        type: "human",
        name: "Local Dev User",
        role: "host",
        status: "active",
      },
      {
        id: bot.id,
        type: "bot",
        name: bot.name,
        role: "lead",
        status: "active",
      },
    ],
  };
}

function buildMockTopicRows(): TopicRow[] {
  const botsMap = new Map(mockBots.map((bot) => [bot.id, bot]));
  return mockTopics.map((topic) => ({
    id: topic.id,
    title: topic.title,
    goal: topic.goal,
    leadBotId: topic.botId,
    leadBotName: botsMap.get(topic.botId)?.name ?? "Mock bot",
    preview: topic.lastMessage ?? "Mock conversation",
    lastActivityAt: null,
    status: topic.status === "done" ? "done" : topic.status === "paused" ? "waiting" : "active",
    inboxSection: topic.status === "done" ? "completed" : topic.status === "paused" ? "paused" : "active",
    unreadCount: 0,
    hasRunningTask: false,
  }));
}

function formatRelativeDate(date: Date | null) {
  if (!date) {
    return "just now";
  }

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.max(1, Math.floor(diffMs / 60000));

  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);

  if (diffHours < 24) {
    return `${diffHours}h ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function formatExactDate(date: Date | null) {
  if (!date) {
    return null;
  }

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatElapsed(date: Date | null) {
  if (!date) {
    return "just now";
  }

  return formatRelativeDate(date).replace(" ago", "");
}

function summarizeTaskEvent(event: {
  eventType: string;
  payload: unknown;
}) {
  if (!event.payload || typeof event.payload !== "object") {
    return event.eventType;
  }

  if ("summary" in event.payload && typeof event.payload.summary === "string") {
    return event.payload.summary;
  }

  if ("errorMessage" in event.payload && typeof event.payload.errorMessage === "string") {
    return event.payload.errorMessage;
  }

  return event.eventType;
}

function isToolEventType(eventType: string) {
  return eventType.startsWith("tool_") || eventType === "skill_catalog_loaded";
}

function getTaskEventArgumentSummary(event: { payload: unknown }) {
  if (!event.payload || typeof event.payload !== "object") {
    return null;
  }

  if ("argumentSummary" in event.payload && typeof event.payload.argumentSummary === "string") {
    return event.payload.argumentSummary;
  }

  return null;
}

function getTaskProviderMetadata(events: Array<{ eventType: string; payload: unknown }>) {
  for (const event of events) {
    if (!event.payload || typeof event.payload !== "object") {
      continue;
    }

    const provider =
      "provider" in event.payload && typeof event.payload.provider === "string"
        ? event.payload.provider
        : null;
    const api =
      "api" in event.payload && typeof event.payload.api === "string"
        ? event.payload.api
        : null;
    const model =
      "model" in event.payload && typeof event.payload.model === "string"
        ? event.payload.model
        : null;

    if (provider || api || model) {
      return { provider, api, model };
    }
  }

  return { provider: null, api: null, model: null };
}

function getTaskFailureKind(
  task: { status: string; errorMessage: string | null },
  events: Array<{ eventType: string; payload: unknown }>,
) {
  if (task.status !== "failed") {
    return null;
  }

  const toolFailure = events.find((event) => event.eventType === "tool_call_failed");

  if (toolFailure?.payload && typeof toolFailure.payload === "object") {
    if ("argumentError" in toolFailure.payload && typeof toolFailure.payload.argumentError === "string") {
      return "tool_args";
    }

    return "tool_runtime";
  }

  const message = task.errorMessage?.toLowerCase() || "";

  if (
    message.includes("openai") ||
    message.includes("model") ||
    message.includes("provider") ||
    message.includes("response")
  ) {
    return "provider";
  }

  return "unknown";
}

function getTaskFailureSummary(
  task: { status: string; errorMessage: string | null; summary: string | null },
  events: Array<{ eventType: string; payload: unknown }>,
) {
  if (task.status !== "failed") {
    return null;
  }

  const toolFailure = events.find((event) => event.eventType === "tool_call_failed");

  if (toolFailure) {
    return summarizeTaskEvent(toolFailure);
  }

  const failedEvent = events.find((event) => event.eventType === "failed");

  if (failedEvent) {
    return summarizeTaskEvent(failedEvent);
  }

  return task.errorMessage || task.summary || "Task failed.";
}

function getLatestTaskEventText(
  events: Array<{
    taskRunId: string;
    eventType: string;
    payload: unknown;
  }>,
  taskRunId: string,
) {
  const event = events.find((item) => item.taskRunId === taskRunId);
  return event ? summarizeTaskEvent(event) : null;
}

function getBotSkillLabels(
  skills: Array<{ label: string; botId?: string }>,
  botId: string,
) {
  const labels = skills
    .filter((skill) => skill.botId === undefined || skill.botId === botId)
    .map((skill) => skill.label);

  return labels.length ? labels : ["Configured"];
}

function matchesActivityFilters(
  task: {
    title: string;
    update: string;
    status: string;
    toolFailureCount: number;
    failureKind?: string | null;
    failureSummary?: string | null;
    providerSource?: string | null;
    providerApi?: string | null;
    model?: string | null;
    toolNames?: string[];
    events?: Array<{ type: string; summary: string; argumentSummary?: string | null }>;
  },
  filters?: {
    query?: string;
    status?: string;
    tool?: string;
    failuresOnly?: boolean;
  },
) {
  if (!filters) {
    return true;
  }

  if (filters.status && filters.status !== "all" && task.status !== filters.status) {
    return false;
  }

  if (filters.failuresOnly && task.toolFailureCount === 0 && task.status !== "failed") {
    return false;
  }

  if (filters.tool && filters.tool !== "all") {
    const hasTool = (task.toolNames ?? []).includes(filters.tool);
    if (!hasTool) {
      return false;
    }
  }

  if (filters.query?.trim()) {
    const needle = filters.query.toLowerCase();
    const haystack = [
      task.title,
      task.update,
      task.failureKind ?? "",
      task.failureSummary ?? "",
      task.providerSource ?? "",
      task.providerApi ?? "",
      task.model ?? "",
      ...(task.toolNames ?? []),
      ...(task.events?.map((event) => `${event.type} ${event.summary} ${event.argumentSummary ?? ""}`) ?? []),
    ]
      .join("\n")
      .toLowerCase();

    if (!haystack.includes(needle)) {
      return false;
    }
  }

  return true;
}
