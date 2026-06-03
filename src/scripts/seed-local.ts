import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import {
  botDefinitions,
  bots,
  messages,
  topicContexts,
  topicParticipants,
  topics,
  users,
} from "@/lib/db/schema";
import { ensureBuiltinSkillsForBot } from "@/lib/skills/store";

const actor = {
  externalAuthId: "local-dev-user",
  email: "local-dev-user@crewmate.local",
  name: "Local Dev User",
};

async function main() {
  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable. Configure DATABASE_URL before seeding.");
  }

  let user = await db.query.users.findFirst({
    where: eq(users.externalAuthId, actor.externalAuthId),
  });

  if (!user) {
    [user] = await db
      .insert(users)
      .values({
        externalAuthId: actor.externalAuthId,
        email: actor.email,
        name: actor.name,
        role: "member",
      })
      .returning();
  }

  const routerBot = await ensureBot({
    userId: user.id,
    name: "Router",
    slug: `router-${user.id.slice(0, 8)}`,
    sourceType: "starter",
    roleSummary: "Default routing bot for new topics.",
    description: "Routes new topics, chooses the first handoff, and keeps context explicit.",
  });

  const strategistBot = await ensureBot({
    userId: user.id,
    name: "Strategist",
    slug: `strategist-${user.id.slice(0, 8)}`,
    sourceType: "starter",
    roleSummary: "Planning and framing specialist.",
    description: "Turns rough requests into scoped plans, tradeoffs, and execution briefs.",
  });

  const builderBot = await ensureBot({
    userId: user.id,
    name: "Builder",
    slug: `builder-${user.id.slice(0, 8)}`,
    sourceType: "starter",
    roleSummary: "Implementation specialist.",
    description: "Handles concrete execution work, prototypes, and implementation drafts.",
  });

  const analystBot = await ensureBot({
    userId: user.id,
    name: "Analyst",
    slug: `analyst-${user.id.slice(0, 8)}`,
    sourceType: "starter",
    roleSummary: "Research and synthesis specialist.",
    description: "Pulls context together, summarizes evidence, and surfaces useful references.",
  });

  const existingTopics = await db
    .select()
    .from(topics)
    .where(eq(topics.botId, routerBot.id))
    .orderBy(desc(topics.updatedAt));

  if (existingTopics.length >= 4) {
    console.log(`Seed skipped. Found ${existingTopics.length} router-owned topics already.`);
    return;
  }

  const seededTopics = await db
    .insert(topics)
    .values([
      {
        botId: routerBot.id,
        title: "Board prep for Tuesday",
        goal: "Build a board-meeting prep thread with agenda, talking points, and open risks.",
        constraints: "Keep it concise and ready for a first pass today.",
        lifecycleStatus: "active",
      },
      {
        botId: routerBot.id,
        title: "Homepage should feel like chat",
        goal: "Push the product away from dashboard patterns and into a real IM shell.",
        constraints: "No always-visible forms in the shell.",
        lifecycleStatus: "active",
      },
      {
        botId: routerBot.id,
        title: "Hiring pipeline digest",
        goal: "Summarize candidate signals and highlight who needs follow-up.",
        constraints: "Surface only concrete evidence.",
        lifecycleStatus: "paused",
      },
      {
        botId: routerBot.id,
        title: "Pricing experiment recap",
        goal: "Summarize what changed, what moved, and what to test next.",
        constraints: "Focus on decisions, not raw numbers.",
        lifecycleStatus: "complete",
      },
    ])
    .returning();

  const [boardTopic, homepageTopic, hiringTopic, pricingTopic] = seededTopics;

  const seededMessages = await db
    .insert(messages)
    .values([
      {
        topicId: boardTopic.id,
        actorType: "user",
        contentMarkdown: "I need a fast board prep pack with agenda, talking points, and a risks summary.",
        messageType: "message",
        metadata: {},
      },
      {
        topicId: boardTopic.id,
        actorType: "system",
        contentMarkdown: "Router suggested involving Strategist for framing and Analyst for supporting evidence.",
        messageType: "status",
        metadata: { event: "participant_updated", note: "Initial routing suggestion." },
      },
      {
        topicId: homepageTopic.id,
        actorType: "user",
        contentMarkdown: "The app still looks like a dashboard. I need it to read like a chat client immediately.",
        messageType: "message",
        metadata: {},
      },
      {
        topicId: homepageTopic.id,
        actorType: "system",
        contentMarkdown: "Router suggested context from an earlier shell-redesign topic.",
        messageType: "status",
        metadata: {
          event: "context_proposed",
          contextType: "topic",
          contextStatus: "pending",
        },
      },
      {
        topicId: hiringTopic.id,
        actorType: "user",
        contentMarkdown: "Give me a concise digest of who is still active in the pipeline and who is waiting on us.",
        messageType: "message",
        metadata: {},
      },
      {
        topicId: pricingTopic.id,
        actorType: "user",
        contentMarkdown: "Recap the pricing experiment and suggest the next move.",
        messageType: "message",
        metadata: {},
      },
    ])
    .returning();

  await db.insert(topicParticipants).values([
    {
      topicId: boardTopic.id,
      email: "casey@example.com",
      name: "Casey",
      role: "collaborator",
      status: "active",
      addedByUserId: user.id,
    },
    {
      topicId: homepageTopic.id,
      email: "designer@example.com",
      name: "Product Designer",
      role: "observer",
      status: "idle",
      addedByUserId: user.id,
    },
    {
      topicId: hiringTopic.id,
      email: "recruiter@example.com",
      name: "Recruiter",
      role: "collaborator",
      status: "pending",
      addedByUserId: user.id,
    },
  ]);

  await db.insert(topicContexts).values([
    {
      topicId: homepageTopic.id,
      referenceTopicId: boardTopic.id,
      note: "Earlier shell decisions may help frame the chat-first cleanup.",
      contextType: "topic",
      status: "pending",
    },
    {
      topicId: pricingTopic.id,
      note: "Revenue moved up after shortening the trial explanation, but trust concerns remain.",
      contextType: "note",
      status: "approved",
    },
  ]);

  const now = new Date();
  for (const [index, topic] of seededTopics.entries()) {
    await db
      .update(topics)
      .set({
        latestMessageAt: seededMessages[Math.min(index * 2, seededMessages.length - 1)]?.createdAt ?? now,
        updatedAt: new Date(now.getTime() - index * 60_000),
      })
      .where(eq(topics.id, topic.id));
  }

  console.log(`Seeded ${seededTopics.length} topics for ${user.email}.`);
  console.log(`Bots: ${[routerBot, strategistBot, builderBot, analystBot].map((bot) => bot.name).join(", ")}`);
}

async function ensureBot(input: {
  userId: string;
  name: string;
  slug: string;
  sourceType: "starter" | "custom" | "installed";
  roleSummary: string;
  description: string;
}) {
  const db = getDb();

  if (!db) {
    throw new Error("Database unavailable.");
  }

  const existing = await db.query.bots.findFirst({
    where: eq(bots.slug, input.slug),
  });

  if (existing) {
    return existing;
  }

  const [bot] = await db
    .insert(bots)
    .values({
      userId: input.userId,
      sourceType: input.sourceType,
      name: input.name,
      slug: input.slug,
      description: input.description,
      roleSummary: input.roleSummary,
      status: "active",
    })
    .returning();

  await db.insert(botDefinitions).values({
    botId: bot.id,
    identityMd: `# ${input.name}\n\n${input.roleSummary}`,
    soulMd: `# Working Style\n\n${input.description}`,
    stylePreset: "structured",
    behaviorPreset: "ask-first",
    capabilityFlags: { planning: true, writing: true, research: true },
    delegationPolicy: { allowDelegation: true },
    riskPolicy: { mode: "warn" },
  });

  await ensureBuiltinSkillsForBot(bot.id, db);

  return bot;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
