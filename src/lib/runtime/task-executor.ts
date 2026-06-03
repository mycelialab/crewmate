import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { botDefinitions, bots, messages, taskRuns, topics } from "@/lib/db/schema";
import { createTaskEventRecord } from "@/lib/runtime/task-events";
import { getRuntimeModelLabel, runModelTurn, type RuntimeConversationMessage } from "@/lib/runtime/openai";
import { publishTopicMessage } from "@/lib/runtime/topic-pubsub";
import { ensureBuiltinSkillsForBot } from "@/lib/skills/store";
import { buildRuntimeEnabledTools, type RuntimeEnabledTool } from "@/lib/tools/runtime";

type QueueTopicTaskInput = {
  topicId: string;
  userMessageId: string;
};

export type RuntimeEvaluationEvent = {
  eventType: string;
  payload: Record<string, unknown>;
};

export type TaskScenarioExpectation = {
  responseMustContain?: string[];
  responseMustNotContain?: string[];
  expectedToolNames?: string[];
  forbiddenToolNames?: string[];
  maxToolFailures?: number;
};

export type TaskScenarioInput = {
  scenarioId: string;
  botName: string;
  roleSummary: string;
  botIdentityMd?: string | null;
  botSoulMd?: string | null;
  topicTitle: string;
  topicGoal: string;
  topicConstraints?: string | null;
  topicMessages: Array<{
    actorType: "user" | "bot" | "system";
    contentMarkdown: string;
  }>;
  enabledSkillKeys?: string[];
  expectations?: TaskScenarioExpectation;
};

export type TaskScenarioEvaluation = {
  scenarioId: string;
  passed: boolean;
  failures: string[];
  source: "openai" | "fallback";
  api: "responses" | "chat_completions" | "fallback";
  model: string | null;
  responseId: string | null;
  outputText: string | null;
  toolCallsRequested: number;
  toolCallsCompleted: number;
  toolCallsFailed: number;
  toolNamesRequested: string[];
  toolNamesCompleted: string[];
  eventSequence: string[];
  events: RuntimeEvaluationEvent[];
};

type ResearchSource = {
  id: string;
  url: string;
  title: string | null;
  kind: "search-result" | "extracted-page";
};

type ResearchState = {
  nextId: number;
  byUrl: Map<string, ResearchSource>;
  totalWebSearchCalls: number;
  webSearchCounts: Map<string, number>;
  hasSearchResults: boolean;
  hasWebExtract: boolean;
};

export async function enqueueTopicTask(input: QueueTopicTaskInput) {
  const db = getDb();

  if (!db) {
    return null;
  }

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, input.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, topic.botId),
  });

  if (!bot) {
    throw new Error("Bot not found");
  }

  const [queuedMessage] = await db.insert(messages).values({
    topicId: topic.id,
    actorType: "system",
    contentMarkdown: `${bot.name} queued a task for this request.`,
    messageType: "status",
    metadata: {
      note: "The request path only enqueues work now. A separate worker process must claim and execute the task run.",
    },
  }).returning();

  await publishTopicMessage(queuedMessage);

  const [taskRun] = await db
    .insert(taskRuns)
    .values({
      topicId: topic.id,
      botId: bot.id,
      initiatingMessageId: input.userMessageId,
      title: buildTaskTitle(topic.title),
      status: "queued",
      runtimeMode: "background",
      summary: `Queued from the latest message in ${topic.title}.`,
    })
    .returning();

  await createTaskEventRecord({
    taskRunId: taskRun.id,
    eventType: "queued",
    payload: {
      topicId: topic.id,
      botId: bot.id,
      runtimeMode: "background",
      summary: taskRun.summary,
    },
  });

  return taskRun;
}

export async function claimNextQueuedTaskRun() {
  const db = getDb();

  if (!db) {
    return null;
  }

  const queuedTask = await db.query.taskRuns.findFirst({
    where: eq(taskRuns.status, "queued"),
    orderBy: asc(taskRuns.id),
  });

  if (!queuedTask) {
    return null;
  }

  const [claimedTask] = await db
    .update(taskRuns)
    .set({
      status: "running",
      summary: `Worker claimed ${queuedTask.title}.`,
      startedAt: new Date(),
      lastHeartbeatAt: new Date(),
    })
    .where(and(eq(taskRuns.id, queuedTask.id), eq(taskRuns.status, "queued")))
    .returning();

  if (claimedTask) {
    await createTaskEventRecord({
      taskRunId: claimedTask.id,
      eventType: "claimed",
      payload: {
        runtimeMode: claimedTask.runtimeMode,
        summary: claimedTask.summary,
      },
    });
  }

  return claimedTask ?? null;
}

export async function executeQueuedTaskRun(taskRunId: string) {
  const db = getDb();

  if (!db) {
    return null;
  }

  const taskRun = await db.query.taskRuns.findFirst({
    where: eq(taskRuns.id, taskRunId),
  });

  if (!taskRun) {
    throw new Error("Task run not found");
  }

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, taskRun.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, taskRun.botId),
  });

  if (!bot) {
    throw new Error("Bot not found");
  }

  const [definition, topicMessages] = await Promise.all([
    db
      .select()
      .from(botDefinitions)
      .where(eq(botDefinitions.botId, bot.id))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db.select().from(messages).where(eq(messages.topicId, topic.id)).orderBy(asc(messages.createdAt)),
  ]);
  const enabledSkills = await ensureBuiltinSkillsForBot(bot.id);
  const enabledTools = buildRuntimeEnabledTools({
    toolKeys: enabledSkills.map((skill) => skill.key),
    toolsets: ["web"],
  });

  await db
    .update(taskRuns)
    .set({
      status: "running",
      summary: buildRunningSummary(bot.name, topic.title),
      lastHeartbeatAt: new Date(),
      startedAt: taskRun.startedAt ?? new Date(),
    })
    .where(eq(taskRuns.id, taskRun.id));

  const [runningMessage] = await db.insert(messages).values({
    topicId: topic.id,
    actorType: "system",
    contentMarkdown: `${bot.name} is working on the latest request.`,
    messageType: "status",
    metadata: {
      note: `A background worker claimed this task and will call ${getRuntimeModelLabel()} when configured.`,
      taskRunId: taskRun.id,
    },
  }).returning();

  await publishTopicMessage(runningMessage);

  await createTaskEventRecord({
    taskRunId: taskRun.id,
    eventType: "running",
    payload: {
      model: getRuntimeModelLabel(),
      runtimeMode: taskRun.runtimeMode,
      summary: buildRunningSummary(bot.name, topic.title),
    },
  });
  await createTaskEventRecord({
    taskRunId: taskRun.id,
    eventType: "skill_catalog_loaded",
      payload: {
      summary: `Loaded ${enabledTools.length} enabled tool(s).`,
      toolKeys: enabledTools.map((tool) => tool.key),
      legacySkillKeys: enabledSkills.map((skill) => skill.key),
      },
    });

  try {
    const response = await runTaskAgentLoop({
      botId: bot.id,
      botName: bot.name,
      roleSummary: bot.roleSummary,
      botIdentityMd: definition?.identityMd ?? null,
      botSoulMd: definition?.soulMd ?? null,
      topicId: topic.id,
      topicTitle: topic.title,
      topicGoal: topic.goal,
      topicConstraints: topic.constraints,
      taskRunId: taskRun.id,
      topicMessages,
      enabledTools,
    });

    const [botReply] = await db
      .insert(messages)
      .values({
        topicId: topic.id,
        actorType: "bot",
        actorBotId: bot.id,
        contentMarkdown: response.outputText ?? "",
        messageType: "result",
        metadata: {
          taskRunId: taskRun.id,
          runtimeMode: taskRun.runtimeMode,
          provider: response.source,
          api: response.api,
          model: response.model,
          responseId: response.responseId,
          toolKeys: enabledTools.map((tool) => tool.key),
          legacySkillKeys: enabledSkills.map((skill) => skill.key),
          note:
            response.source === "openai"
              ? `Generated by ${response.model} via Chat Completions tool-calling.`
              : "OPENAI_API_KEY is not configured.",
        },
      })
      .returning();

    await publishTopicMessage(botReply);

    const finishedAt = new Date();
    const completedSummary =
      response.source === "openai"
        ? `Returned a live ${response.model} response for ${topic.title}.`
        : `Returned a setup note for ${topic.title} because OPENAI_API_KEY is not configured.`;

    await db
      .update(taskRuns)
      .set({
        status: "completed",
        summary: completedSummary,
        lastHeartbeatAt: finishedAt,
        finishedAt,
      })
      .where(eq(taskRuns.id, taskRun.id));

    await createTaskEventRecord({
      taskRunId: taskRun.id,
      eventType: "final_response_generated",
      payload: {
        summary: `Generated the final response for ${topic.title}.`,
        provider: response.source,
        api: response.api,
        model: response.model,
        responseId: response.responseId,
      },
    });

    await createTaskEventRecord({
      taskRunId: taskRun.id,
      eventType: "completed",
      payload: {
        provider: response.source,
        api: response.api,
        model: response.model,
        responseId: response.responseId,
        summary: completedSummary,
      },
    });

    const [completedMessage] = await db.insert(messages).values({
      topicId: topic.id,
      actorType: "system",
      contentMarkdown: `${bot.name} completed the task run.`,
      messageType: "status",
      metadata: {
        note:
          response.source === "openai"
            ? "Worker persisted live model output. Queue-backed continuation is active."
            : "Worker completed the task without a live model call because OPENAI_API_KEY is not configured.",
        taskRunId: taskRun.id,
      },
    }).returning();

    await publishTopicMessage(completedMessage);

    await db
      .update(topics)
      .set({
        latestMessageAt: finishedAt,
        updatedAt: finishedAt,
        lifecycleStatus: topic.lifecycleStatus === "draft" ? "active" : topic.lifecycleStatus,
      })
      .where(eq(topics.id, topic.id));

    return {
      taskRunId: taskRun.id,
      status: "completed" as const,
      botReply,
    };
  } catch (error) {
    const finishedAt = new Date();
    const errorMessage = error instanceof Error ? error.message : "Unknown runtime error.";
    const failedSummary = `Task failed while requesting model output for ${topic.title}.`;

    await db
      .update(taskRuns)
      .set({
        status: "failed",
        summary: failedSummary,
        errorMessage,
        lastHeartbeatAt: finishedAt,
        finishedAt,
      })
      .where(eq(taskRuns.id, taskRun.id));

    await createTaskEventRecord({
      taskRunId: taskRun.id,
      eventType: "failed",
      payload: {
        errorMessage,
        summary: failedSummary,
      },
    });

    const [failedMessage] = await db.insert(messages).values({
      topicId: topic.id,
      actorType: "system",
      contentMarkdown: `${bot.name} failed to complete the task run.`,
      messageType: "status",
      metadata: {
        note: errorMessage,
        taskRunId: taskRun.id,
      },
    }).returning();

    await publishTopicMessage(failedMessage);

    await db
      .update(topics)
      .set({
        latestMessageAt: finishedAt,
        updatedAt: finishedAt,
        lifecycleStatus: topic.lifecycleStatus === "draft" ? "active" : topic.lifecycleStatus,
      })
      .where(eq(topics.id, topic.id));

    return {
      taskRunId: taskRun.id,
      status: "failed" as const,
      errorMessage,
    };
  }
}

export async function retryTaskRun(taskRunId: string) {
  const db = getDb();

  if (!db) {
    return null;
  }

  const existing = await db.query.taskRuns.findFirst({
    where: eq(taskRuns.id, taskRunId),
  });

  if (!existing) {
    throw new Error("Task run not found");
  }

  if (existing.status !== "failed") {
    throw new Error("Only failed task runs can be retried.");
  }

  if (!existing.initiatingMessageId) {
    throw new Error("This task run cannot be retried because it has no initiating message.");
  }

  const topic = await db.query.topics.findFirst({
    where: eq(topics.id, existing.topicId),
  });

  if (!topic) {
    throw new Error("Topic not found");
  }

  const bot = await db.query.bots.findFirst({
    where: eq(bots.id, existing.botId),
  });

  if (!bot) {
    throw new Error("Bot not found");
  }

  const [queuedMessage] = await db.insert(messages).values({
    topicId: topic.id,
    actorType: "system",
    contentMarkdown: `${bot.name} queued a retry for this request.`,
    messageType: "status",
    metadata: {
      note: `Retry requested from task run ${existing.id}. A worker will reprocess the same initiating message.`,
      retryOfTaskRunId: existing.id,
    },
  }).returning();

  await publishTopicMessage(queuedMessage);

  const [retriedTaskRun] = await db
    .insert(taskRuns)
    .values({
      topicId: existing.topicId,
      botId: existing.botId,
      initiatingMessageId: existing.initiatingMessageId,
      title: existing.title,
      status: "queued",
      runtimeMode: existing.runtimeMode,
      summary: `Retry queued from task run ${existing.id}.`,
    })
    .returning();

  await createTaskEventRecord({
    taskRunId: retriedTaskRun.id,
    eventType: "retried",
    payload: {
      summary: `Queued a retry from task run ${existing.id}.`,
      retryOfTaskRunId: existing.id,
      previousStatus: existing.status,
      previousErrorMessage: existing.errorMessage,
    },
  });

  await createTaskEventRecord({
    taskRunId: retriedTaskRun.id,
    eventType: "queued",
    payload: {
      topicId: existing.topicId,
      botId: existing.botId,
      runtimeMode: existing.runtimeMode,
      summary: retriedTaskRun.summary,
      retryOfTaskRunId: existing.id,
    },
  });

  return retriedTaskRun;
}

function buildTaskTitle(topicTitle: string) {
  return `respond to ${topicTitle}`;
}

function buildRunningSummary(botName: string, topicTitle: string) {
  return `${botName} is preparing a response for ${topicTitle}.`;
}

function buildTranscript(input: {
  botName: string;
  topicMessages: Array<{
    actorType: string;
    contentMarkdown: string;
  }>;
}) {
  const conversation = input.topicMessages
    .filter((message) => message.actorType === "user" || message.actorType === "bot")
    .slice(-12)
    .map((message) => {
      const actor = message.actorType === "bot" ? input.botName : "User";
      return `${actor}: ${message.contentMarkdown}`;
    });

  return conversation.length ? conversation.join("\n\n") : "No prior user or bot conversation.";
}

function getLatestUserMessage(input: {
  topicMessages: Array<{
    actorType: string;
    contentMarkdown: string;
  }>;
  fallback: string;
}) {
  for (let index = input.topicMessages.length - 1; index >= 0; index -= 1) {
    const message = input.topicMessages[index];
    if (message.actorType === "user") {
      return message.contentMarkdown;
    }
  }

  return input.fallback;
}

async function runTaskAgentLoop(input: {
  botId: string;
  botName: string;
  roleSummary: string;
  botIdentityMd?: string | null;
  botSoulMd?: string | null;
  topicId: string;
  topicTitle: string;
  topicGoal: string;
  topicConstraints?: string | null;
  taskRunId: string;
  topicMessages: Array<{
    actorType: string;
    contentMarkdown: string;
  }>;
  enabledTools: RuntimeEnabledTool[];
  onEvent?: (event: RuntimeEvaluationEvent) => Promise<void> | void;
}) {
  const latestUserMessage = getLatestUserMessage({
    topicMessages: input.topicMessages,
    fallback: "No user message was found for this task run.",
  });
  const researchState = createResearchState();
  const preferResearchBrief = shouldPreferResearchBrief(latestUserMessage, input.enabledTools);
  const instructions = buildAgentInstructions(input);
  const conversation: RuntimeConversationMessage[] = [
    {
      role: "user",
      content: buildAgentUserInput({
        topicTitle: input.topicTitle,
      topicGoal: input.topicGoal,
      topicConstraints: input.topicConstraints,
      transcript: buildTranscript({
        botName: input.botName,
        topicMessages: input.topicMessages,
      }),
      latestUserMessage,
      enabledTools: input.enabledTools,
    }),
  },
];
  for (let step = 0; step < 6; step += 1) {
    const enabledToolsForTurn = getRuntimeToolsForTurn({
      enabledTools: input.enabledTools,
      researchState,
      step,
      preferResearchBrief,
    });
    const tools = enabledToolsForTurn.map((tool) => ({
      name: tool.key,
      description: buildRuntimeToolDescription(tool),
      parameters: z.toJSONSchema(tool.definition.inputSchema),
    }));

    const turn = await runModelTurn({
      instructions,
      messages: conversation,
      tools,
    });

    if (!turn.toolCalls.length) {
      if (!turn.outputText) {
        throw new Error("Model returned neither tool calls nor final text.");
      }

      return turn;
    }

    conversation.push({
      role: "assistant",
      content: turn.outputText || "",
      toolCalls: turn.toolCalls,
    });

    for (const toolCall of turn.toolCalls) {
      const tool = enabledToolsForTurn.find((entry) => entry.key === toolCall.name);
      const argumentSummary = summarizeToolArguments(toolCall.parsedArguments);

      await emitRuntimeEvent(input, {
        eventType: "tool_call_requested",
        payload: {
          summary: `Model requested ${toolCall.name}.`,
          toolName: toolCall.name,
          callId: toolCall.callId,
          argumentSummary,
          argumentStatus: toolCall.parsedArguments === null ? "invalid" : "received",
        },
      });

      if (!tool) {
        const forcedFinalTurn = await attemptForcedFinalResponse({
          instructions,
          conversation,
          researchState,
        });

        if (forcedFinalTurn) {
          return forcedFinalTurn;
        }

        const errorText = `Skill ${toolCall.name} is not enabled for this bot.`;

        conversation.push({
          role: "tool",
          toolCallId: toolCall.callId,
          toolName: toolCall.name,
          content: errorText,
        });

        await emitRuntimeEvent(input, {
          eventType: "tool_call_failed",
          payload: {
            summary: errorText,
            toolName: toolCall.name,
            callId: toolCall.callId,
            argumentSummary,
            argumentStatus: toolCall.parsedArguments === null ? "invalid" : "received",
          },
        });
        continue;
      }

      await emitRuntimeEvent(input, {
        eventType: "tool_call_started",
        payload: {
          summary: `Running ${tool.label}.`,
          toolName: toolCall.name,
          callId: toolCall.callId,
          argumentSummary,
          argumentStatus: "valid",
        },
      });

      const parsed = tool.definition.inputSchema.safeParse(toolCall.parsedArguments);

      if (!parsed.success) {
        const forcedFinalTurn = await attemptForcedFinalResponse({
          instructions,
          conversation,
          researchState,
        });

        if (forcedFinalTurn) {
          return forcedFinalTurn;
        }

        const errorText = `Invalid arguments for ${tool.label}.`;

        conversation.push({
          role: "tool",
          toolCallId: toolCall.callId,
          toolName: toolCall.name,
          content: errorText,
        });

        await emitRuntimeEvent(input, {
          eventType: "tool_call_failed",
          payload: {
            summary: errorText,
            toolName: toolCall.name,
            callId: toolCall.callId,
            argumentSummary,
            argumentStatus: "invalid",
            argumentError: parsed.error.issues[0]?.message ?? "Argument validation failed.",
          },
        });
        continue;
      }

      const webSearchGuardMessage = getWebSearchGuardMessage(toolCall.name, parsed.data, researchState);

      if (webSearchGuardMessage) {
        const forcedFinalTurn = await attemptForcedFinalResponse({
          instructions,
          conversation,
          researchState,
        });

        if (forcedFinalTurn) {
          return forcedFinalTurn;
        }

        conversation.push({
          role: "tool",
          toolCallId: toolCall.callId,
          toolName: toolCall.name,
          content: webSearchGuardMessage,
        });

        await emitRuntimeEvent(input, {
          eventType: "tool_call_failed",
          payload: {
            summary: webSearchGuardMessage,
            toolName: toolCall.name,
            callId: toolCall.callId,
            argumentSummary,
            argumentStatus: "valid",
          },
        });
        continue;
      }

      const result = await tool.definition.run(
        {
          botId: input.botId,
          botName: input.botName,
          topicId: input.topicId,
          topicTitle: input.topicTitle,
          taskRunId: input.taskRunId,
          userMessage: latestUserMessage,
        },
        parsed.data,
      );

      await emitRuntimeEvent(input, {
        eventType: "tool_call_completed",
        payload: {
          summary: result.summary,
          toolName: toolCall.name,
          callId: toolCall.callId,
        },
      });

      const citationSummary = registerResearchSources({
        toolName: toolCall.name,
        structuredOutput: result.structuredOutput,
      }, researchState);

      conversation.push({
        role: "tool",
        toolCallId: toolCall.callId,
        toolName: toolCall.name,
        content: formatSkillResult(result, toolCall.name, citationSummary),
      });

      await emitRuntimeEvent(input, {
        eventType: "tool_result_attached",
        payload: {
          summary: `Attached result from ${tool.label}.`,
          toolName: toolCall.name,
          callId: toolCall.callId,
          sourceIds: citationSummary?.sourceIds ?? [],
        },
      });
    }
  }

  const forcedFinalTurn = await attemptForcedFinalResponse({
    instructions,
    conversation,
    researchState,
  });

  if (forcedFinalTurn) {
    return forcedFinalTurn;
  }

  throw new Error("Model exceeded the maximum tool-calling steps.");
}

async function emitRuntimeEvent(
  input: {
    taskRunId: string;
    onEvent?: (event: RuntimeEvaluationEvent) => Promise<void> | void;
  },
  event: RuntimeEvaluationEvent,
) {
  if (input.onEvent) {
    await input.onEvent(event);
    return;
  }

  await createTaskEventRecord({
    taskRunId: input.taskRunId,
    eventType: event.eventType,
    payload: event.payload,
  });
}

export async function evaluateTaskScenario(
  input: TaskScenarioInput,
): Promise<TaskScenarioEvaluation> {
  const enabledTools = buildRuntimeEnabledTools({
    toolKeys: input.enabledSkillKeys,
  });
  const events: RuntimeEvaluationEvent[] = [];

  try {
    const response = await runTaskAgentLoop({
      botId: input.scenarioId,
      botName: input.botName,
      roleSummary: input.roleSummary,
      botIdentityMd: input.botIdentityMd ?? null,
      botSoulMd: input.botSoulMd ?? null,
      topicId: input.scenarioId,
      topicTitle: input.topicTitle,
      topicGoal: input.topicGoal,
      topicConstraints: input.topicConstraints ?? null,
      taskRunId: input.scenarioId,
      topicMessages: input.topicMessages,
      enabledTools,
      onEvent(event) {
        events.push(event);
      },
    });

    const evaluation = buildScenarioEvaluation({
      input,
      response,
      events,
      failed: false,
    });

    return evaluation;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown evaluation failure.";
    events.push({
      eventType: "failed",
      payload: {
        errorMessage: message,
        summary: message,
      },
    });

    return buildScenarioEvaluation({
      input,
      response: {
        source: "fallback",
        api: "fallback",
        model: null,
        responseId: null,
        outputText: null,
      },
      events,
      failed: true,
      failureMessage: message,
    });
  }
}

function buildAgentInstructions(input: {
  botName: string;
  roleSummary: string;
  botIdentityMd?: string | null;
  botSoulMd?: string | null;
  enabledTools?: RuntimeEnabledTool[];
}) {
  const toolCatalog = input.enabledTools?.length
    ? [
        "Available tools:",
        ...input.enabledTools.map((tool) => `- ${buildToolPromptLine(tool)}`),
      ].join("\n")
    : null;

  return [
    `You are ${input.botName}, an AI collaborator inside Crewmate.`,
    `Role summary: ${input.roleSummary}`,
    "Your job is to answer the latest user request correctly, not to maximize tool usage.",
    "Use a tool only if it will reduce uncertainty, extract concrete structure, or produce an artifact that the final answer actually needs.",
    "If the user explicitly asks for a plan, draft, structured artifact, summary, or reference extraction and a matching tool exists, prefer calling that tool before answering.",
    "If you can answer directly from the conversation, do not call a tool just to restate the same information.",
    "Prefer the most specific single tool over chaining multiple broad tools.",
    input.enabledTools?.some((tool) => tool.key === "research_brief")
      ? "If the user asks for public-web research with citations or source-backed findings, prefer research_brief before manually chaining web_search and web_extract."
      : null,
    "After receiving a tool result, synthesize it into the answer. Do not dump raw JSON unless the user explicitly asked for structured data.",
    "If a tool returns partial information or placeholders, say what is still missing instead of pretending the result is complete.",
    hasWebResearchTools(input.enabledTools)
      ? "If you use facts from web research tools, cite them inline with the source IDs attached in tool results, like [S1] or [S1][S2]. End the answer with a Sources section listing only the cited source IDs, titles, and URLs."
      : null,
    hasWebResearchTools(input.enabledTools)
      ? "Prefer citing extracted pages over bare search snippets when both are available, and never invent a citation that was not attached by a tool result."
      : null,
    hasWebResearchTools(input.enabledTools)
      ? "For web research, search sparingly. Once a search returns relevant URLs, switch to web_extract on the best 1-3 sources instead of repeating searches."
      : null,
    "When you finish, return one direct user-facing answer in plain text or markdown.",
    "Do not output tool calls, XML tags, or internal protocol syntax in the final answer.",
    toolCatalog,
    input.botIdentityMd?.trim() ? `Identity:\n${input.botIdentityMd}` : null,
    input.botSoulMd?.trim() ? `Working style:\n${input.botSoulMd}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildAgentUserInput(input: {
  topicTitle: string;
  topicGoal: string;
  topicConstraints?: string | null;
  transcript: string;
  latestUserMessage: string;
  enabledTools?: RuntimeEnabledTool[];
}) {
  const constraints = input.topicConstraints?.trim() ? input.topicConstraints : "None recorded.";
  const suggestedTools = getSuggestedToolNames(input.latestUserMessage, input.enabledTools ?? []);

  return [
    `Topic: ${input.topicTitle}`,
    `Goal: ${input.topicGoal}`,
    `Constraints: ${constraints}`,
    "",
    "Recent conversation:",
    input.transcript,
    "",
    "Latest user request:",
    input.latestUserMessage,
    suggestedTools.length
      ? ["", "Likely useful tools for this request:", ...suggestedTools.map((tool) => `- ${tool}`)].join("\n")
      : null,
  ].join("\n");
}

function formatSkillResult(
  result: {
  summary: string;
  outputText: string;
  structuredOutput?: Record<string, unknown>;
  },
  toolName?: string,
  citationSummary?: { sourceIds: string[]; sourceLines: string[] } | null,
) {
  return [
    `Tool summary: ${result.summary}`,
    "",
    "Primary output:",
    result.outputText,
    citationSummary?.sourceLines.length
      ? [
          "",
          "Citable sources from this tool result:",
          ...citationSummary.sourceLines,
          "",
          "When using web-derived facts in the final answer, cite them inline with these source IDs and include a Sources section.",
        ].join("\n")
      : null,
    toolName === "web_search"
      ? [
          "",
          "Research workflow hint:",
          "If the results are relevant, choose the best 1-3 URLs above and call web_extract next. Avoid repeating web_search unless the results were empty or clearly off-topic.",
        ].join("\n")
      : null,
    toolName === "research_brief"
      ? [
          "",
          "Research workflow hint:",
          "If this brief includes usable source packets, answer from them directly instead of calling raw web_search again. Only continue searching if the brief is empty or clearly off-topic.",
        ].join("\n")
      : null,
    toolName === "web_extract" && citationSummary?.sourceIds.length
      ? [
          "",
          "Research workflow hint:",
          `If you use evidence from this page, cite ${citationSummary.sourceIds.map((id) => `[${id}]`).join("") } in the final answer.`,
        ].join("\n")
      : null,
    result.structuredOutput
      ? [
          "",
          "Structured data:",
          JSON.stringify(result.structuredOutput, null, 2),
          "",
          "Use the primary output for the user-facing response. Use the structured data only when it adds necessary precision.",
        ].join("\n")
      : null,
  ]
    .filter(Boolean)
    .join("\n");
}

function createResearchState(): ResearchState {
  return {
    nextId: 1,
    byUrl: new Map<string, ResearchSource>(),
    totalWebSearchCalls: 0,
    webSearchCounts: new Map<string, number>(),
    hasSearchResults: false,
    hasWebExtract: false,
  };
}

function getRuntimeToolsForTurn(input: {
  enabledTools: RuntimeEnabledTool[];
  researchState: ResearchState;
  step: number;
  preferResearchBrief: boolean;
}) {
  if (input.preferResearchBrief && input.step === 0) {
    return input.enabledTools.filter((tool) => tool.key === "research_brief");
  }

  if (input.researchState.hasSearchResults && !input.researchState.hasWebExtract) {
    return input.enabledTools.filter((tool) => tool.key !== "web_search" && tool.key !== "research_brief");
  }

  if (!shouldDisableResearchTools(input.researchState)) {
    return input.enabledTools;
  }

  return input.enabledTools.filter((tool) => {
    return tool.key !== "research_brief" && tool.key !== "web_search" && tool.key !== "web_extract";
  });
}

function shouldDisableResearchTools(state: ResearchState) {
  return state.hasWebExtract && state.byUrl.size >= 2;
}

function shouldPreferResearchBrief(
  latestUserMessage: string,
  enabledTools: RuntimeEnabledTool[],
) {
  const hasResearchBrief = enabledTools.some((tool) => tool.key === "research_brief");

  if (!hasResearchBrief) {
    return false;
  }

  const text = latestUserMessage.toLowerCase();

  return matchesAny(text, [
    "research",
    "search the web",
    "public web",
    "sources",
    "source-backed",
    "citation",
    "citations",
    "recent",
    "latest",
    "compare sources",
  ]);
}

async function attemptForcedFinalResponse(input: {
  instructions: string;
  conversation: RuntimeConversationMessage[];
  researchState: ResearchState;
}) {
  if (!input.researchState.byUrl.size) {
    return null;
  }

  const turn = await runModelTurn({
    instructions: input.instructions,
    messages: [
      ...input.conversation,
      {
        role: "user",
        content:
          "You already have gathered source material in prior tool results. No more tool calls are available. Answer the latest user request now using only those materials, cite inline with the provided source IDs, and end with a Sources section.",
      },
    ],
    tools: [],
  });

  return turn.outputText ? turn : null;
}

function hasWebResearchTools(enabledTools?: RuntimeEnabledTool[]) {
  return enabledTools?.some((tool) => tool.key === "web_search" || tool.key === "web_extract") ?? false;
}

function registerResearchSources(
  input: {
    toolName: string;
    structuredOutput?: Record<string, unknown>;
  },
  state: ResearchState,
) {
  const candidates = extractResearchSourceCandidates(input.toolName, input.structuredOutput);

  if (!candidates.length) {
    return null;
  }

  const sources = candidates.map((candidate) => upsertResearchSource(candidate, state));

  if (input.toolName === "web_search") {
    state.hasSearchResults = true;
  }

  if (input.toolName === "web_extract") {
    state.hasWebExtract = true;
  }

  if (input.toolName === "research_brief" && sources.length) {
    state.hasSearchResults = true;
    state.hasWebExtract = true;
  }

  return {
    sourceIds: sources.map((source) => source.id),
    sourceLines: sources.map((source) => formatResearchSourceLine(source)),
  };
}

function getWebSearchGuardMessage(
  toolName: string,
  parsedArguments: unknown,
  state: ResearchState,
) {
  if (toolName !== "web_search") {
    return null;
  }

  const query = getStringRecordValue(parsedArguments, "query");

  if (!query) {
    return null;
  }

  const normalizedQuery = normalizeSearchQuery(query);
  const priorCount = state.webSearchCounts.get(normalizedQuery) ?? 0;

  if (state.hasSearchResults && !state.hasWebExtract) {
    return "Search results with usable URLs are already attached. Do not run another web_search yet; pick the best result and call web_extract on that URL first.";
  }

  if (priorCount >= 1) {
    return "You already ran web_search for this query. Reuse the existing results, pick a result URL to inspect with web_extract, or change the query materially.";
  }

  if (state.totalWebSearchCalls >= 3) {
    return "You already used several web searches in this task. Stop searching and either extract one of the sources you found or answer from the evidence already collected.";
  }

  state.totalWebSearchCalls += 1;
  state.webSearchCounts.set(normalizedQuery, priorCount + 1);
  return null;
}

function extractResearchSourceCandidates(
  toolName: string,
  structuredOutput?: Record<string, unknown>,
) {
  if (!structuredOutput) {
    return [];
  }

  if (toolName === "web_search") {
    const results = structuredOutput.results;

    if (!Array.isArray(results)) {
      return [];
    }

    return results.flatMap((entry) => {
      const url = getStringRecordValue(entry, "url");

      if (!url) {
        return [];
      }

      return [{
        url,
        title: getStringRecordValue(entry, "title"),
        kind: "search-result" as const,
      }];
    });
  }

  if (toolName === "web_extract") {
    const url = getStringRecordValue(structuredOutput, "url");

    if (!url) {
      return [];
    }

    return [{
      url,
      title: getStringRecordValue(structuredOutput, "title"),
      kind: "extracted-page" as const,
    }];
  }

  if (toolName === "research_brief") {
    const sources = (structuredOutput as { sources?: unknown }).sources;

    if (!Array.isArray(sources)) {
      return [];
    }

    return sources.flatMap((entry) => {
      const url = getStringRecordValue(entry, "url");

      if (!url) {
        return [];
      }

      return [{
        url,
        title: getStringRecordValue(entry, "title"),
        kind: "extracted-page" as const,
      }];
    });
  }

  return [];
}

function upsertResearchSource(
  candidate: {
    url: string;
    title: string | null;
    kind: "search-result" | "extracted-page";
  },
  state: ResearchState,
) {
  const normalizedUrl = candidate.url.trim();
  const existing = state.byUrl.get(normalizedUrl);

  if (existing) {
    if (!existing.title && candidate.title) {
      existing.title = candidate.title;
    }

    if (candidate.kind === "extracted-page") {
      existing.kind = "extracted-page";
    }

    return existing;
  }

  const source: ResearchSource = {
    id: `S${state.nextId}`,
    url: normalizedUrl,
    title: candidate.title,
    kind: candidate.kind,
  };

  state.nextId += 1;
  state.byUrl.set(normalizedUrl, source);
  return source;
}

function formatResearchSourceLine(source: ResearchSource) {
  const title = source.title?.trim() || "Untitled source";
  const kindLabel = source.kind === "extracted-page" ? "extracted page" : "search result";
  return `- [${source.id}] ${title} — ${source.url} (${kindLabel})`;
}

function getStringRecordValue(value: unknown, key: string) {
  if (!value || typeof value !== "object") {
    return null;
  }

  const candidate = (value as Record<string, unknown>)[key];
  return typeof candidate === "string" && candidate.trim() ? candidate.trim() : null;
}

function normalizeSearchQuery(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

function buildRuntimeToolDescription(
  tool: RuntimeEnabledTool,
) {
  return [
    tool.description,
    `Use when: ${describeWhenToUse(tool)}.`,
    `Avoid when: ${describeWhenNotToUse(tool)}.`,
    `Returns: ${describeToolReturn(tool)}.`,
  ].join(" ");
}

function buildToolPromptLine(
  tool: RuntimeEnabledTool,
) {
  return `${tool.key}: ${tool.description} Use when ${describeWhenToUse(tool)}. Avoid when ${describeWhenNotToUse(tool)}.`;
}

function describeWhenToUse(
  tool: RuntimeEnabledTool,
) {
  if (tool.promptHints?.whenToUse) {
    return tool.promptHints.whenToUse;
  }

  switch (tool.key) {
    case "topic-summary":
      return "you need a compact recap of the recent topic transcript before answering";
    case "constraint-extractor":
      return "you need to pull explicit requirements, prohibitions, or boundaries from text";
    case "task-decomposer":
      return "the user needs an ordered plan, steps, dependencies, or risks";
    case "reference-extractor":
      return "you need concrete references such as links, file paths, quoted strings, headings, or ticket IDs";
    case "structured-reply":
      return "you need a response outline with a clear structure and stated constraints";
    case "artifact-draft":
      return "the answer should include a first-pass brief, plan, spec, or summary draft";
    default:
      return "the tool directly helps produce information the final answer needs";
  }
}

function describeWhenNotToUse(
  tool: RuntimeEnabledTool,
) {
  if (tool.promptHints?.whenNotToUse) {
    return tool.promptHints.whenNotToUse;
  }

  switch (tool.key) {
    case "topic-summary":
      return "the recent transcript is already short and you can answer directly";
    case "constraint-extractor":
      return "constraints are already explicit and few enough to cite directly";
    case "task-decomposer":
      return "the user asked for a simple answer rather than a plan";
    case "reference-extractor":
      return "there are no likely concrete references to extract";
    case "structured-reply":
      return "the final answer can be written directly without an intermediate outline";
    case "artifact-draft":
      return "the user did not ask for a draftable artifact or the missing context is too severe";
    default:
      return "the tool would only rephrase information you already have";
  }
}

function describeToolReturn(
  tool: RuntimeEnabledTool,
) {
  return tool.outputMode === "structured"
    ? "a concise text result plus structured data fields you can synthesize into the final answer"
    : "plain text you can adapt into the final answer";
}

function getSuggestedToolNames(
  latestUserMessage: string,
  enabledTools: RuntimeEnabledTool[],
) {
  const text = latestUserMessage.toLowerCase();
  const suggestions: string[] = [];

  if (matchesAny(text, ["plan", "steps", "dependencies", "risks", "roadmap"])) {
    suggestions.push("task-decomposer");
  }

  if (matchesAny(text, ["find", "search", "look up", "research", "github", "website", "web", "source", "sources"])) {
    suggestions.push("research_brief");
    suggestions.push("web_search");
  }

  if (matchesAny(text, ["read", "extract", "url", "link", "citation", "citations", "source text", "page"])) {
    suggestions.push("research_brief");
    suggestions.push("web_extract");
  }

  if (matchesAny(text, ["extract", "reference", "references", "link", "ticket", "file path", "heading"])) {
    suggestions.push("reference-extractor");
  }

  if (matchesAny(text, ["draft", "spec", "brief", "summary", "write"])) {
    suggestions.push("artifact-draft");
  }

  if (matchesAny(text, ["constraint", "must", "avoid", "should", "requirement"])) {
    suggestions.push("constraint-extractor");
  }

  if (matchesAny(text, ["outline", "reply", "respond"])) {
    suggestions.push("structured-reply");
  }

  const enabledToolKeys = new Set(enabledTools.map((tool) => tool.key));
  return [...new Set(suggestions)].filter((tool) => enabledToolKeys.has(tool));
}

function matchesAny(text: string, patterns: string[]) {
  return patterns.some((pattern) => text.includes(pattern));
}

function summarizeToolArguments(value: unknown) {
  if (value === null || value === undefined) {
    return "unparseable arguments";
  }

  if (typeof value !== "object" || Array.isArray(value)) {
    return `value=${summarizeArgumentValue(value)}`;
  }

  const entries = Object.entries(value)
    .slice(0, 4)
    .map(([key, entryValue]) => `${key}=${summarizeArgumentValue(entryValue)}`);

  if (!entries.length) {
    return "no arguments";
  }

  return entries.join("; ");
}

function summarizeArgumentValue(value: unknown): string {
  if (typeof value === "string") {
    return truncateArgumentText(value.replace(/\s+/g, " ").trim(), 48);
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.length ? `[${value.length} items]` : "[]";
  }

  if (value && typeof value === "object") {
    return `{${Object.keys(value).length} keys}`;
  }

  return String(value);
}

function truncateArgumentText(value: string, maxLength: number) {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength - 1)}…`;
}

function buildScenarioEvaluation(input: {
  input: TaskScenarioInput;
  response: {
    source: "openai" | "fallback";
    api: "responses" | "chat_completions" | "fallback";
    model: string | null;
    responseId: string | null;
    outputText: string | null;
  };
  events: RuntimeEvaluationEvent[];
  failed: boolean;
  failureMessage?: string;
}): TaskScenarioEvaluation {
  const toolNamesRequested = input.events
    .filter((event) => event.eventType === "tool_call_requested")
    .flatMap((event) => typeof event.payload.toolName === "string" ? [event.payload.toolName] : []);
  const toolNamesCompleted = input.events
    .filter((event) => event.eventType === "tool_call_completed")
    .flatMap((event) => typeof event.payload.toolName === "string" ? [event.payload.toolName] : []);
  const failures = evaluateScenarioExpectations({
    expectations: input.input.expectations,
    outputText: input.response.outputText ?? "",
    toolNamesRequested,
    toolCallsFailed: input.events.filter((event) => event.eventType === "tool_call_failed").length,
  });

  if (input.failureMessage) {
    failures.unshift(input.failureMessage);
  }

  return {
    scenarioId: input.input.scenarioId,
    passed: !input.failed && failures.length === 0,
    failures,
    source: input.response.source,
    api: input.response.api,
    model: input.response.model,
    responseId: input.response.responseId,
    outputText: input.response.outputText,
    toolCallsRequested: toolNamesRequested.length,
    toolCallsCompleted: toolNamesCompleted.length,
    toolCallsFailed: input.events.filter((event) => event.eventType === "tool_call_failed").length,
    toolNamesRequested,
    toolNamesCompleted,
    eventSequence: input.events.map((event) => event.eventType),
    events: input.events,
  };
}

function evaluateScenarioExpectations(input: {
  expectations?: TaskScenarioExpectation;
  outputText: string;
  toolNamesRequested: string[];
  toolCallsFailed: number;
}) {
  if (!input.expectations) {
    return [];
  }

  const failures: string[] = [];
  const lowerOutput = input.outputText.toLowerCase();

  for (const needle of input.expectations.responseMustContain ?? []) {
    if (!lowerOutput.includes(needle.toLowerCase())) {
      failures.push(`Missing expected response text: ${needle}`);
    }
  }

  for (const needle of input.expectations.responseMustNotContain ?? []) {
    if (lowerOutput.includes(needle.toLowerCase())) {
      failures.push(`Found forbidden response text: ${needle}`);
    }
  }

  for (const toolName of input.expectations.expectedToolNames ?? []) {
    if (!input.toolNamesRequested.includes(toolName)) {
      failures.push(`Expected tool was not requested: ${toolName}`);
    }
  }

  for (const toolName of input.expectations.forbiddenToolNames ?? []) {
    if (input.toolNamesRequested.includes(toolName)) {
      failures.push(`Forbidden tool was requested: ${toolName}`);
    }
  }

  if (
    input.expectations.maxToolFailures !== undefined &&
    input.toolCallsFailed > input.expectations.maxToolFailures
  ) {
    failures.push(
      `Tool failures exceeded limit: ${input.toolCallsFailed} > ${input.expectations.maxToolFailures}`,
    );
  }

  return failures;
}
