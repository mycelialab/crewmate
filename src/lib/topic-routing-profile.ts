import type { TopicRow } from "@/lib/data/read-models";

export type MatchableTopicProfile = Pick<
  TopicRow,
  "id" | "title" | "leadBotName" | "goal" | "preview" | "status" | "inboxSection" | "hasRunningTask"
>;

export function buildTopicRoutingProfile(topic: MatchableTopicProfile) {
  const aliases = deriveTopicAliases(topic);
  const intents = deriveTopicIntents(topic);

  return {
    topicId: topic.id,
    title: topic.title,
    aliases,
    leadBotName: topic.leadBotName,
    status: topic.status,
    inboxSection: topic.inboxSection,
    hasRunningTask: topic.hasRunningTask,
    goal: topic.goal,
    preview: topic.preview,
    intents,
    text: [
      `Title: ${topic.title}`,
      aliases.length ? `Aliases: ${aliases.join(', ')}` : null,
      `Lead bot: ${topic.leadBotName}`,
      `Goal: ${topic.goal}`,
      `Preview: ${topic.preview}`,
      `Status: ${topic.status}`,
      `Inbox section: ${topic.inboxSection}`,
      topic.hasRunningTask ? "Signal: active work in progress" : null,
      intents.length ? `Likely intents: ${intents.join(', ')}` : null,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

function deriveTopicAliases(topic: MatchableTopicProfile) {
  const aliases = new Set<string>();
  const compactTitle = topic.title.replace(/\s+/g, " ").trim();

  if (compactTitle) {
    aliases.add(compactTitle);
  }

  const strippedTitle = compactTitle.replace(/topic|thread|chat/gi, "").replace(/\s+/g, " ").trim();
  if (strippedTitle && strippedTitle !== compactTitle) {
    aliases.add(strippedTitle);
  }

  for (const token of compactTitle.split(/[\s\-_/]+/).map((item) => item.trim()).filter(Boolean)) {
    if (token.length >= 4) {
      aliases.add(token);
    }
  }

  return [...aliases].slice(0, 8);
}

function deriveTopicIntents(topic: MatchableTopicProfile) {
  const source = `${topic.title} ${topic.goal} ${topic.preview}`.toLowerCase();
  const intents = new Set<string>();

  if (source.includes("invite") || source.includes("邀请")) {
    intents.add("invite collaborators");
  }

  if (source.includes("access") || source.includes("权限") || source.includes("访问")) {
    intents.add("manage access");
  }

  if (source.includes("deploy") || source.includes("vps") || source.includes("部署")) {
    intents.add("deployment work");
  }

  if (source.includes("billing") || source.includes("payment") || source.includes("支付")) {
    intents.add("billing changes");
  }

  if (source.includes("dark mode") || source.includes("theme") || source.includes("深色")) {
    intents.add("ui polish");
  }

  if (!intents.size) {
    intents.add("continue existing work");
  }

  return [...intents];
}
