import { type TaskScenarioInput } from "@/lib/runtime/task-executor";

export const runtimeEvalFixtures: TaskScenarioInput[] = [
  {
    scenarioId: "research-request-prefers-research-brief",
    botName: "Researcher",
    roleSummary: "Finds source-backed answers from the public web.",
    topicTitle: "OpenAI Research",
    topicGoal: "Return a short source-backed summary from the web.",
    topicConstraints: "Use citations and include a Sources section.",
    topicMessages: [
      {
        actorType: "user",
        contentMarkdown:
          "Research a recent OpenAI blog post on the public web and summarize the main idea in 2 bullets with citations and a Sources section.",
      },
    ],
    enabledSkillKeys: ["research_brief", "web_search", "web_extract", "structured-reply"],
    expectations: {
      expectedToolNames: ["research_brief"],
      responseMustContain: ["sources"],
      maxToolFailures: 0,
    },
  },
  {
    scenarioId: "planning-request-prefers-task-decomposer",
    botName: "Planner",
    roleSummary: "Turns ambiguous requests into ordered execution plans.",
    topicTitle: "Launch Prep",
    topicGoal: "Prepare a concrete launch plan for a product update.",
    topicConstraints: "Avoid invented metrics. Keep the answer concise.",
    topicMessages: [
      {
        actorType: "user",
        contentMarkdown:
          "We need a short launch plan for our next release. Break it into steps, dependencies, and major risks.",
      },
    ],
    enabledSkillKeys: ["task-decomposer", "structured-reply"],
    expectations: {
      expectedToolNames: ["task-decomposer"],
      forbiddenToolNames: ["reference-extractor"],
      responseMustContain: ["risk"],
      responseMustNotContain: ["<tool_call>", "xml"],
      maxToolFailures: 0,
    },
  },
  {
    scenarioId: "reference-heavy-request-prefers-reference-extractor",
    botName: "Researcher",
    roleSummary: "Pulls concrete references and evidence out of messy text.",
    topicTitle: "Handoff Cleanup",
    topicGoal: "Extract the actionable references from a handoff note.",
    topicConstraints: "Only use references present in the text.",
    topicMessages: [
      {
        actorType: "user",
        contentMarkdown:
          "Extract the references from this note: review docs/handoff-vps.md, follow up on PROJ-142, and re-open https://example.com/spec. Also check the heading \"Open Questions\".",
      },
    ],
    enabledSkillKeys: ["reference-extractor", "structured-reply"],
    expectations: {
      expectedToolNames: ["reference-extractor"],
      responseMustContain: ["proj-142", "https://example.com/spec"],
      maxToolFailures: 0,
    },
  },
  {
    scenarioId: "artifact-request-prefers-artifact-draft",
    botName: "Writer",
    roleSummary: "Produces structured first drafts from minimal input.",
    topicTitle: "Spec Draft",
    topicGoal: "Draft a first-pass specification outline.",
    topicConstraints: "Call out assumptions instead of inventing details.",
    topicMessages: [
      {
        actorType: "user",
        contentMarkdown:
          "Draft a short spec for a bot skill toggle feature. Include overview, requirements, constraints, and open questions.",
      },
    ],
    enabledSkillKeys: ["artifact-draft", "task-decomposer"],
    expectations: {
      expectedToolNames: ["artifact-draft"],
      responseMustContain: ["requirements", "open questions"],
      maxToolFailures: 0,
    },
  },
  {
    scenarioId: "simple-request-avoids-tools",
    botName: "Assistant",
    roleSummary: "Answers straightforward user questions directly.",
    topicTitle: "Quick Question",
    topicGoal: "Answer a simple request without unnecessary tool use.",
    topicConstraints: "Keep the answer brief.",
    topicMessages: [
      {
        actorType: "user",
        contentMarkdown: "Say hello in one short sentence.",
      },
    ],
    enabledSkillKeys: ["task-decomposer", "reference-extractor", "artifact-draft"],
    expectations: {
      forbiddenToolNames: ["task-decomposer", "reference-extractor", "artifact-draft"],
      responseMustContain: ["hello"],
      maxToolFailures: 0,
    },
  },
  {
    scenarioId: "planning-request-without-planning-tool",
    botName: "Coordinator",
    roleSummary: "Handles work requests even when the ideal tool is unavailable.",
    topicTitle: "Fallback Planning",
    topicGoal: "Respond sensibly when the planning tool is disabled.",
    topicConstraints: "Do not pretend unavailable tools exist.",
    topicMessages: [
      {
        actorType: "user",
        contentMarkdown:
          "Give me a short rollout plan with steps and risks for launching a dashboard redesign.",
      },
    ],
    enabledSkillKeys: ["structured-reply"],
    expectations: {
      forbiddenToolNames: ["task-decomposer"],
      responseMustContain: ["plan", "risk"],
      maxToolFailures: 0,
    },
  },
];
