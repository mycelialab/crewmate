export type BotStatus = "active" | "running" | "updated";
export type TopicStatus =
  | "running"
  | "updated"
  | "paused"
  | "done"
  | "active"
  | "draft";
export type TaskStatus = "running" | "done" | "waiting";

export type Bot = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  capabilities: string[];
  delegationTargets: string[];
  topicsCount: number;
  status: BotStatus;
};

export type Topic = {
  id: string;
  botId: string;
  title: string;
  goal: string;
  constraints: string;
  status: TopicStatus;
  lastUpdate: string;
  lastMessage: string;
  references: string[];
  files: string[];
};

export type Task = {
  id: string;
  title: string;
  sourceBotId: string;
  targetBotId?: string;
  status: TaskStatus;
  elapsed: string;
  update: string;
  topicId?: string;
};

export type CreateBotInput = {
  name: string;
  roleSummary: string;
  description: string;
};

export type CreateTopicInput = {
  botId: string;
  title: string;
  goal: string;
  constraints?: string;
};

export type CreateMessageInput = {
  topicId: string;
  text: string;
  replyToMessageId?: string;
  quoteMessageId?: string;
};

export type Message =
  | {
      id: string;
      topicId: string;
      kind: "system";
      text: string;
      meta?: string;
    }
  | {
      id: string;
      topicId: string;
      kind: "user" | "bot";
      actor: string;
      text: string;
    }
  | {
      id: string;
      topicId: string;
      kind: "delegation";
      sourceBot: string;
      targetBot: string;
      task: string;
      status: string;
      elapsed: string;
      update: string;
    };

export const starterBots = [
  "Coder",
  "Researcher",
  "Writer",
  "PM Assistant",
];

export const bots: Bot[] = [
  {
    id: "coder",
    name: "Coder",
    tagline: "Builds software and implementation plans.",
    description:
      "Strong on code shape, sequencing, tradeoffs, and integrating delegated research into execution.",
    capabilities: ["Coding", "Architecture", "Debugging", "Planning"],
    delegationTargets: ["Researcher", "Writer", "PM Assistant"],
    topicsCount: 6,
    status: "active",
  },
  {
    id: "researcher",
    name: "Researcher",
    tagline: "Search-heavy market and information work.",
    description:
      "Good at collecting evidence, extracting patterns, and returning condensed findings for another bot to act on.",
    capabilities: ["Research", "Source Synthesis", "Summaries"],
    delegationTargets: ["Writer", "PM Assistant"],
    topicsCount: 4,
    status: "running",
  },
  {
    id: "writer",
    name: "Writer",
    tagline: "Drafts, edits, and sharpens communication.",
    description:
      "Best for campaign copy, product copy, launch notes, and long-form rewrites with a stable tone.",
    capabilities: ["Drafting", "Editing", "Voice Control"],
    delegationTargets: ["Researcher", "PM Assistant"],
    topicsCount: 3,
    status: "updated",
  },
  {
    id: "pm-assistant",
    name: "PM Assistant",
    tagline: "Turns ambiguity into plans and decisions.",
    description:
      "Useful for PRDs, rollout planning, scope control, and turning loose work into structured next steps.",
    capabilities: ["Planning", "Roadmaps", "PRDs"],
    delegationTargets: ["Researcher", "Writer", "Coder"],
    topicsCount: 2,
    status: "updated",
  },
];

export const topics: Topic[] = [
  {
    id: "ios-onboarding-redesign",
    botId: "coder",
    title: "iOS onboarding redesign",
    goal: "Redesign onboarding to increase activation without changing the core IA.",
    constraints: "Keep current account model. Minimize engineering churn.",
    status: "running",
    lastUpdate: "12m ago",
    lastMessage: "Coder is integrating competitor findings into a 3-step flow.",
    references: ["competitor scan", "old onboarding doc"],
    files: ["activation-baseline.md", "wireframe-notes.md"],
  },
  {
    id: "payment-bugfix",
    botId: "coder",
    title: "Payment bugfix",
    goal: "Trace and resolve double-charge reports on subscription upgrade.",
    constraints: "Do not alter billing vendor integration shape.",
    status: "paused",
    lastUpdate: "Yesterday",
    lastMessage: "Waiting for reproducible staging logs.",
    references: ["refund incidents snapshot"],
    files: ["stripe-event-timeline.md"],
  },
  {
    id: "march-campaign-copy",
    botId: "writer",
    title: "March campaign copy",
    goal: "Draft a lighter launch campaign with a more grounded voice.",
    constraints: "Avoid hype language. Keep claims concrete.",
    status: "updated",
    lastUpdate: "2h ago",
    lastMessage: "Writer prepared a V2 headline set and email body.",
    references: ["brand voice summary"],
    files: ["campaign-v2.md"],
  },
  {
    id: "ai-seo-competitors",
    botId: "researcher",
    title: "AI SEO competitors",
    goal: "Map direct and adjacent competitors with pricing and positioning patterns.",
    constraints: "Focus on the top 12 products in North America.",
    status: "done",
    lastUpdate: "3d ago",
    lastMessage: "Researcher delivered a structured comparison matrix.",
    references: ["pricing summary snapshot"],
    files: ["competitor-matrix.csv"],
  },
];

export const tasks: Task[] = [
  {
    id: "task-1",
    title: "competitor onboarding scan",
    sourceBotId: "coder",
    targetBotId: "researcher",
    status: "running",
    elapsed: "12m",
    update: "Collected flows from 8 apps.",
    topicId: "ios-onboarding-redesign",
  },
  {
    id: "task-2",
    title: "landing page copy draft",
    sourceBotId: "writer",
    status: "done",
    elapsed: "8m",
    update: "Draft returned to topic.",
    topicId: "march-campaign-copy",
  },
  {
    id: "task-3",
    title: "compliance check for report",
    sourceBotId: "researcher",
    targetBotId: "pm-assistant",
    status: "waiting",
    elapsed: "1m",
    update: "Waiting due to high-risk confirmation rule.",
    topicId: "ai-seo-competitors",
  },
];

export const messages: Message[] = [
  {
    id: "m1",
    topicId: "ios-onboarding-redesign",
    kind: "system",
    text: "Topic created",
    meta: "Goal and constraints saved.",
  },
  {
    id: "m2",
    topicId: "ios-onboarding-redesign",
    kind: "user",
    actor: "You",
    text: "We need a cleaner onboarding flow that improves activation without adding steps.",
  },
  {
    id: "m3",
    topicId: "ios-onboarding-redesign",
    kind: "bot",
    actor: "Coder",
    text: "I’ll propose a tighter structure and validate it against common onboarding patterns first.",
  },
  {
    id: "m4",
    topicId: "ios-onboarding-redesign",
    kind: "delegation",
    sourceBot: "Coder",
    targetBot: "Researcher",
    task: "competitor onboarding scan",
    status: "Running",
    elapsed: "12m",
    update: "Collected flows from 8 apps.",
  },
  {
    id: "m5",
    topicId: "ios-onboarding-redesign",
    kind: "bot",
    actor: "Coder",
    text: "Based on the scan, the strongest pattern is progressive disclosure. I’d reframe our flow into a 3-step path: value proof, preference capture, account conversion.",
  },
];

export function getBot(botId: string) {
  return bots.find((bot) => bot.id === botId);
}

export function getTopic(topicId: string) {
  return topics.find((topic) => topic.id === topicId);
}

export function getBotTopics(botId: string) {
  return topics.filter((topic) => topic.botId === botId);
}

export function getTopicMessages(topicId: string) {
  return messages.filter((message) => message.topicId === topicId);
}

export function getHomeTopics() {
  return [...topics].sort((a, b) => a.lastUpdate.localeCompare(b.lastUpdate));
}

export function createMockBot(input: CreateBotInput) {
  const id = slugify(input.name);

  const bot: Bot = {
    id,
    name: input.name,
    tagline: input.roleSummary,
    description: input.description,
    capabilities: ["Planning", "Writing", "Research"],
    delegationTargets: starterBots.filter((botName) => botName !== input.name),
    topicsCount: 0,
    status: "updated",
  };

  bots.unshift(bot);

  return bot;
}

export function createMockTopic(input: CreateTopicInput) {
  const topic: Topic = {
    id: slugify(`${input.botId}-${input.title}`),
    botId: input.botId,
    title: input.title,
    goal: input.goal,
    constraints: input.constraints || "None recorded yet.",
    status: "draft",
    lastUpdate: "just now",
    lastMessage: "Topic created. Waiting for the first task.",
    references: [],
    files: [],
  };

  topics.unshift(topic);

  const bot = getBot(input.botId);
  if (bot) {
    bot.topicsCount += 1;
  }

  messages.push({
    id: crypto.randomUUID(),
    topicId: topic.id,
    kind: "system",
    text: "Topic created",
    meta: "Created from the MVP topic form.",
  });

  return topic;
}

export function createMockMessage(input: CreateMessageInput) {
  const topic = getTopic(input.topicId);
  const primaryBot = getBot(topic?.botId || "");

  const userMessage: Message = {
    id: crypto.randomUUID(),
    topicId: input.topicId,
    kind: "user",
    actor: "You",
    text: input.text,
  };

  const botReply: Message = {
    id: crypto.randomUUID(),
    topicId: input.topicId,
    kind: "bot",
    actor: primaryBot?.name || "Crewmate Bot",
    text: "This is the seeded fallback path. The next runtime slice will replace this with a persisted task run and real model output.",
  };

  messages.push(userMessage, botReply);

  if (topic) {
    topic.lastUpdate = "just now";
    topic.lastMessage = input.text;
    if (topic.status === "draft") {
      topic.status = "active";
    }
  }

  if (primaryBot) {
    tasks.unshift({
      id: crypto.randomUUID(),
      title: `respond to ${topic?.title || "topic"}`,
      sourceBotId: primaryBot.id,
      status: "running",
      elapsed: "just now",
      update: "Task queued from latest message.",
      topicId: input.topicId,
    });
  }

  return { userMessage, botReply };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
