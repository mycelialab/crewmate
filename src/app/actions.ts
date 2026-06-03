"use server";

import { redirect } from "next/navigation";
import { getViewerActor, requireSessionIfConfigured, requireWorkspaceAccess } from "@/lib/auth/guards";
import {
  addAccessInviteRecord,
  createBotRecord,
  createTopicMessageRecord,
  createTopicRecord,
  createTopicSystemMessageRecord,
  addTopicRoutingAlias,
  updateTopicRecord,
  updateTopicLifecycleRecord,
  createTopicWithDefaultBot,
  listTopicRoutingMemories,
  rememberTopicRoutingPhrase,
  addTopicParticipant,
  updateTopicParticipantRecord,
  attachTopicContext,
  proposeTopicContext,
  decideTopicContextRecord,
  decideTaskRunRecord,
  removeAccessInviteRecord,
  removeTopicRoutingAlias,
  resendAccessInviteRecord,
  retryTaskRunRecord,
  setUserRoleRecord,
  setBotSkillEnabledRecord,
} from "@/lib/data/write-models";
import { getTopicInboxShellReadModel } from "@/lib/data/read-models";
import { decideInboxRoute } from "@/lib/inbox-routing";
import {
  confirmInboxTopicRouteInputSchema,
  addAccessInviteInputSchema,
  addTopicRoutingAliasInputSchema,
  createInboxTopicInputSchema,
  createBotInputSchema,
  createTopicInputSchema,
  createTopicRouterInputSchema,
  updateTopicInputSchema,
  updateTopicLifecycleInputSchema,
  attachTopicContextInputSchema,
  getFormDataInput,
  inviteIdInputSchema,
  parseInputOrThrow,
  postTopicMessageInputSchema,
  removeTopicRoutingAliasInputSchema,
  routeInboxMessageInputSchema,
  setBotSkillEnabledInputSchema,
  taskRunIdInputSchema,
  taskRunDecisionInputSchema,
  setUserRoleInputSchema,
  addTopicParticipantInputSchema,
  updateTopicParticipantInputSchema,
  proposeTopicContextInputSchema,
  decideTopicContextInputSchema,
} from "@/lib/input-validation";

export async function createBotAction(formData: FormData) {
  const { name, roleSummary, description } = parseInputOrThrow(createBotInputSchema, {
    name: getFormDataInput(formData, "name"),
    roleSummary: getFormDataInput(formData, "roleSummary"),
    description: getFormDataInput(formData, "description"),
  });

  await requireWorkspaceAccess();
  const session = await requireSessionIfConfigured();
  const bot = await createBotRecord(
    { name, roleSummary, description },
    session?.userId
      ? {
          externalAuthId: session.userId,
          email: `${session.userId}@crewmate.local`,
          name: "Crewmate User",
        }
      : undefined,
  );

  redirect(`/bots/${bot.id}`);
}

export async function createTopicAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { botId, title, goal, constraints } = parseInputOrThrow(createTopicInputSchema, {
    botId: getFormDataInput(formData, "botId"),
    title: getFormDataInput(formData, "title"),
    goal: getFormDataInput(formData, "goal"),
    constraints: getFormDataInput(formData, "constraints"),
  });

  const topic = await createTopicRecord({
    botId,
    title,
    goal,
    constraints: constraints || undefined,
  });

  redirect(`/topics/${topic.id}`);
}

export async function createRouterTopicAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { title, goal, constraints } = parseInputOrThrow(createTopicRouterInputSchema, {
    title: getFormDataInput(formData, "title"),
    goal: getFormDataInput(formData, "goal"),
    constraints: getFormDataInput(formData, "constraints"),
  });
  const session = await requireSessionIfConfigured();
  const actor =
    session?.userId
      ? {
          externalAuthId: session.userId,
          email: `${session.userId}@crewmate.local`,
          name: "Crewmate User",
        }
      : undefined;

  const topic = await createTopicWithDefaultBot(
    {
      title,
      goal,
      constraints: constraints || undefined,
    },
    actor,
  );

  redirect(`/topics/${topic.id}`);
}

export async function postTopicMessageAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { topicId, text, replyToMessageId, quoteMessageId } = parseInputOrThrow(postTopicMessageInputSchema, {
    topicId: getFormDataInput(formData, "topicId"),
    text: getFormDataInput(formData, "text"),
    replyToMessageId: getFormDataInput(formData, "replyToMessageId") || undefined,
    quoteMessageId: getFormDataInput(formData, "quoteMessageId") || undefined,
  });

  const result = await createTopicMessageRecord({ topicId, text, replyToMessageId, quoteMessageId });
  const taskRun = "taskRun" in result ? result.taskRun : undefined;
  const nextParams = new URLSearchParams();
  nextParams.set("composeOutcome", taskRun ? "queued-task" : "sent");
  nextParams.set("composeMessageId", result.userMessage.id);

  if (taskRun?.id) {
    nextParams.set("composeTaskId", taskRun.id);
  }

  redirect(`/topics/${topicId}?${nextParams.toString()}#message-${result.userMessage.id}`);
}

export async function routeInboxMessageAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { text } = parseInputOrThrow(routeInboxMessageInputSchema, {
    text: getFormDataInput(formData, "text"),
  });

  const actor = await getViewerActor();
  const { topics } = await getTopicInboxShellReadModel(actor);
  const memories = await listTopicRoutingMemories(topics.map((topic) => topic.id));
  const decision = decideInboxRoute(text, topics, memories);
  const resolvedDecision = await decision;

  if (resolvedDecision.kind === "existing-topic") {
    await createTopicMessageRecord({
      topicId: resolvedDecision.topicId,
      text,
    });

    const nextParams = new URLSearchParams();
    nextParams.set("routeOutcome", "existing-topic");
    nextParams.set("routeReason", resolvedDecision.reason.slice(0, 500));
    if (resolvedDecision.matchedAlias) {
      nextParams.set("routeAlias", resolvedDecision.matchedAlias.slice(0, 120));
    }

    redirect(`/topics/${resolvedDecision.topicId}?${nextParams.toString()}`);
  }

  if (resolvedDecision.kind === "ask-user") {
    const nextParams = new URLSearchParams();
    nextParams.set("draft", resolvedDecision.draft.slice(0, 4000));
    nextParams.set(
      "routeCandidates",
      resolvedDecision.candidates
        .map((candidate) => candidate.topicId)
        .join(","),
    );
    nextParams.set("routeCandidateMeta", JSON.stringify(resolvedDecision.candidates));
    nextParams.set("routeReason", resolvedDecision.reason);
    nextParams.set("suggestedTitle", resolvedDecision.suggestedTitle);

    redirect(`/?${nextParams.toString()}`);
  }

  const session = await requireSessionIfConfigured();
  const sessionActor =
    session?.userId
      ? {
          externalAuthId: session.userId,
          email: `${session.userId}@crewmate.local`,
          name: "Crewmate User",
        }
      : undefined;

  const topic = await createTopicWithDefaultBot(
    {
      title: resolvedDecision.title,
      goal: resolvedDecision.goal,
      constraints: undefined,
    },
    sessionActor,
  );

  await createTopicMessageRecord({
    topicId: topic.id,
    text,
  });
  await createTopicSystemMessageRecord({
    topicId: topic.id,
    text: "Crewmate started a new topic from Inbox.",
    event: "inbox_topic_started",
    note: buildInboxTopicAcknowledgement({ title: resolvedDecision.title, text }),
  });

  const nextParams = new URLSearchParams();
  nextParams.set("routeOutcome", "new-topic");
  nextParams.set("routeReason", resolvedDecision.reason.slice(0, 500));

  redirect(`/topics/${topic.id}?${nextParams.toString()}`);
}

export async function confirmInboxTopicRouteAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { topicId, text } = parseInputOrThrow(confirmInboxTopicRouteInputSchema, {
    topicId: getFormDataInput(formData, "topicId"),
    text: getFormDataInput(formData, "text"),
  });

  await rememberTopicRoutingPhrase({ topicId, phrase: text, source: "user_confirmed" });
  await createTopicMessageRecord({ topicId, text });
  const nextParams = new URLSearchParams();
  nextParams.set("routeOutcome", "confirmed-topic");
  nextParams.set("routeReason", "You confirmed that this request should continue inside this topic.");
  redirect(`/topics/${topicId}?${nextParams.toString()}`);
}

export async function createInboxTopicAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { text, title } = parseInputOrThrow(createInboxTopicInputSchema, {
    text: getFormDataInput(formData, "text"),
    title: getFormDataInput(formData, "title"),
  });

  const session = await requireSessionIfConfigured();
  const sessionActor =
    session?.userId
      ? {
          externalAuthId: session.userId,
          email: `${session.userId}@crewmate.local`,
          name: "Crewmate User",
        }
      : undefined;

  const topic = await createTopicWithDefaultBot(
    {
      title,
      goal: text,
      constraints: undefined,
    },
    sessionActor,
  );

  await createTopicMessageRecord({ topicId: topic.id, text });
  await createTopicSystemMessageRecord({
    topicId: topic.id,
    text: "Crewmate started a new topic from Inbox.",
    event: "inbox_topic_started",
    note: buildInboxTopicAcknowledgement({ title, text }),
  });
  const nextParams = new URLSearchParams();
  nextParams.set("routeOutcome", "new-topic");
  nextParams.set("routeReason", "You chose to start a new topic from Inbox.");
  redirect(`/topics/${topic.id}?${nextParams.toString()}`);
}

function buildInboxTopicAcknowledgement(input: { title: string; text: string }) {
  const trimmedText = input.text.trim();
  const normalizedText = trimmedText.replace(/\s+/g, " ");
  const summary = normalizedText.length > 160 ? `${normalizedText.slice(0, 157)}...` : normalizedText;

  if (!summary) {
    return `Working brief: ${input.title}. Next step: continue in this topic so Crewmate can keep the context isolated.`;
  }

  return `Working brief: ${input.title}. Interpreted request: ${summary}. Next step: continue in this topic so Crewmate can keep the context isolated.`;
}

export async function addTopicRoutingAliasAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { topicId, alias } = parseInputOrThrow(addTopicRoutingAliasInputSchema, {
    topicId: getFormDataInput(formData, "topicId"),
    alias: getFormDataInput(formData, "alias"),
  });

  await addTopicRoutingAlias({ topicId, alias });
  redirect(`/topics/${topicId}`);
}

export async function removeTopicRoutingAliasAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { aliasId, topicId } = parseInputOrThrow(removeTopicRoutingAliasInputSchema, {
    aliasId: getFormDataInput(formData, "aliasId"),
    topicId: getFormDataInput(formData, "topicId"),
  });

  await removeTopicRoutingAlias({ aliasId, topicId });
  redirect(`/topics/${topicId}`);
}

export async function updateTopicAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { topicId, title, goal, constraints } = parseInputOrThrow(updateTopicInputSchema, {
    topicId: getFormDataInput(formData, "topicId"),
    title: getFormDataInput(formData, "title"),
    goal: getFormDataInput(formData, "goal"),
    constraints: getFormDataInput(formData, "constraints"),
  });

  const topic = await updateTopicRecord({
    topicId,
    title,
    goal,
    constraints: constraints || undefined,
  });

  redirect(`/topics/${topic.id}`);
}

export async function updateTopicLifecycleAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { topicId, lifecycleStatus } = parseInputOrThrow(updateTopicLifecycleInputSchema, {
    topicId: getFormDataInput(formData, "topicId"),
    lifecycleStatus: getFormDataInput(formData, "lifecycleStatus"),
  });

  const topic = await updateTopicLifecycleRecord({ topicId, lifecycleStatus });
  redirect(`/topics/${topic.id}`);
}

export async function inviteTopicParticipantAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { topicId, email, name, role, status } = parseInputOrThrow(addTopicParticipantInputSchema, {
    topicId: getFormDataInput(formData, "topicId"),
    email: getFormDataInput(formData, "email"),
    name: getFormDataInput(formData, "name"),
  });

  await addTopicParticipant({ topicId, email, name: name || undefined, role, status });

  redirect(`/topics/${topicId}`);
}

export async function attachTopicContextAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { topicId, referenceTopicId, note } = parseInputOrThrow(attachTopicContextInputSchema, {
    topicId: getFormDataInput(formData, "topicId"),
    referenceTopicId: getFormDataInput(formData, "referenceTopicId") || undefined,
    note: getFormDataInput(formData, "note"),
  });

  await attachTopicContext({ topicId, referenceTopicId, note });

  redirect(`/topics/${topicId}`);
}

export async function proposeTopicContextAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { topicId, referenceTopicId, note } = parseInputOrThrow(proposeTopicContextInputSchema, {
    topicId: getFormDataInput(formData, "topicId"),
    referenceTopicId: getFormDataInput(formData, "referenceTopicId") || undefined,
    note: getFormDataInput(formData, "note"),
  });

  await proposeTopicContext({ topicId, referenceTopicId, note });

  redirect(`/topics/${topicId}`);
}

export async function decideTopicContextAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { topicId, contextId, decision } = parseInputOrThrow(decideTopicContextInputSchema, {
    topicId: getFormDataInput(formData, "topicId"),
    contextId: getFormDataInput(formData, "contextId"),
    decision: getFormDataInput(formData, "decision"),
  });

  await decideTopicContextRecord({ topicId, contextId, decision });

  redirect(`/topics/${topicId}`);
}

export async function updateTopicParticipantAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { topicId, participantId, role, status } = parseInputOrThrow(updateTopicParticipantInputSchema, {
    topicId: getFormDataInput(formData, "topicId"),
    participantId: getFormDataInput(formData, "participantId"),
    role: getFormDataInput(formData, "role"),
    status: getFormDataInput(formData, "status"),
  });

  await updateTopicParticipantRecord({ topicId, participantId, role, status });

  redirect(`/topics/${topicId}`);
}

export async function setBotSkillEnabledAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { botId, skillKey, nextValue } = parseInputOrThrow(setBotSkillEnabledInputSchema, {
    botId: getFormDataInput(formData, "botId"),
    skillKey: getFormDataInput(formData, "skillKey"),
    nextValue: getFormDataInput(formData, "nextValue"),
  });

  await setBotSkillEnabledRecord({
    botId,
    skillKey,
    isEnabled: nextValue === "enabled",
  });

  redirect(`/bots/${botId}`);
}

export async function addAccessInviteAction(formData: FormData) {
  const { email, note } = parseInputOrThrow(addAccessInviteInputSchema, {
    email: getFormDataInput(formData, "email"),
    note: getFormDataInput(formData, "note"),
  });

  await addAccessInviteRecord({
    email,
    note: note || undefined,
  });

  redirect("/admin/invites");
}

export async function removeAccessInviteAction(formData: FormData) {
  const { inviteId } = parseInputOrThrow(inviteIdInputSchema, {
    inviteId: getFormDataInput(formData, "inviteId"),
  });

  await removeAccessInviteRecord({ inviteId });
  redirect("/admin/invites");
}

export async function resendAccessInviteAction(formData: FormData) {
  const { inviteId } = parseInputOrThrow(inviteIdInputSchema, {
    inviteId: getFormDataInput(formData, "inviteId"),
  });

  await resendAccessInviteRecord({ inviteId });
  redirect("/admin/invites");
}

export async function retryTaskRunAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { taskRunId } = parseInputOrThrow(taskRunIdInputSchema, {
    taskRunId: getFormDataInput(formData, "taskRunId"),
  });

  const taskRun = await retryTaskRunRecord({ taskRunId });
  redirect(taskRun?.topicId ? `/activity/logs?q=${taskRun.id}` : "/activity/logs");
}

export async function decideTaskRunAction(formData: FormData) {
  await requireWorkspaceAccess();
  const { taskRunId, decision } = parseInputOrThrow(taskRunDecisionInputSchema, {
    taskRunId: getFormDataInput(formData, "taskRunId"),
    decision: getFormDataInput(formData, "decision"),
  });

  const taskRun = await decideTaskRunRecord({ taskRunId, decision });
  redirect(taskRun?.topicId ? `/topics/${taskRun.topicId}` : "/");
}

export async function setUserRoleAction(formData: FormData) {
  const { userId, role } = parseInputOrThrow(setUserRoleInputSchema, {
    userId: getFormDataInput(formData, "userId"),
    role: getFormDataInput(formData, "role"),
  });

  await setUserRoleRecord({
    userId,
    role,
  });
  redirect("/admin/invites");
}
