import { z } from "zod";
import { type SkillDefinition } from "@/lib/skills/types";

const taskDecomposerInputSchema = z.object({
  request: z.string().min(1),
  goal: z.string().optional(),
  constraints: z.array(z.string().min(1)).default([]),
  maxSteps: z.number().int().positive().max(8).default(5),
});

export const taskDecomposerSkill: SkillDefinition<z.infer<typeof taskDecomposerInputSchema>> = {
  key: "task-decomposer",
  label: "Task Decomposer",
  description: "Break a request into ordered steps, dependencies, risks, and the immediate next action.",
  category: "analysis",
  origin: "builtin",
  outputMode: "structured",
  status: "active",
  inputSchema: taskDecomposerInputSchema,
  configSchema: z.object({}),
  run(_context, input) {
    const normalizedRequest = normalizeLine(input.request);
    const normalizedGoal = input.goal ? normalizeLine(input.goal) : null;
    const normalizedConstraints = input.constraints.map(normalizeLine).filter(Boolean);
    const baseSteps = buildSteps({
      request: normalizedRequest,
      goal: normalizedGoal,
      constraints: normalizedConstraints,
    }).slice(0, input.maxSteps);

    const dependencies = [
      normalizedGoal ? `Confirm success criteria for: ${normalizedGoal}` : null,
      normalizedConstraints.length ? `Respect stated constraints before execution.` : null,
      "Confirm any missing inputs or source material before final delivery.",
    ].filter(Boolean);

    const risks = [
      normalizedConstraints.length ? "Constraints may block the most direct implementation path." : null,
      needsClarification(normalizedRequest) ? "The request contains ambiguity that may require clarification." : null,
      "Hidden assumptions in the request could produce the wrong output shape.",
    ].filter(Boolean);

    const openQuestions = buildOpenQuestions({
      request: normalizedRequest,
      goal: normalizedGoal,
      constraints: normalizedConstraints,
    });
    const nextAction = baseSteps[0] ?? "Clarify the immediate objective.";

    return {
      summary: `Decomposed the request into ${baseSteps.length} step(s).`,
      outputText: [
        "Execution plan",
        "",
        "Steps:",
        ...baseSteps.map((step, index) => `${index + 1}. ${step}`),
        "",
        "Dependencies:",
        ...dependencies.map((item) => `- ${item}`),
        "",
        "Risks:",
        ...risks.map((item) => `- ${item}`),
        "",
        "Open questions:",
        ...(openQuestions.length ? openQuestions.map((item) => `- ${item}`) : ["- None identified."]),
        "",
        `Immediate next action: ${nextAction}`,
      ].join("\n"),
      structuredOutput: {
        request: normalizedRequest,
        goal: normalizedGoal,
        constraints: normalizedConstraints,
        steps: baseSteps,
        dependencies,
        risks,
        openQuestions,
        nextAction,
      },
    };
  },
};

function buildSteps(input: {
  request: string;
  goal: string | null;
  constraints: string[];
}) {
  const steps = [
    `Clarify the exact deliverable for: ${input.request}`,
    input.goal ? `Map the work against the stated goal: ${input.goal}` : "Define the target outcome and success criteria.",
    input.constraints.length ? `Check the plan against ${input.constraints.length} stated constraint(s).` : "Identify any operational constraints or boundaries.",
    "Produce the first concrete draft or implementation pass.",
    "Review the result for gaps, risks, and missing evidence.",
    "Prepare the final response with explicit assumptions and next steps.",
  ];

  return dedupeLines(steps);
}

function buildOpenQuestions(input: {
  request: string;
  goal: string | null;
  constraints: string[];
}) {
  const questions = [
    input.goal ? null : "What does success look like for this request?",
    input.constraints.length ? null : "What constraints must not be violated?",
    needsClarification(input.request) ? "Which specific scope, audience, or output format is expected?" : null,
  ];

  return dedupeLines(questions.filter(Boolean));
}

function needsClarification(value: string) {
  const lowered = value.toLowerCase();
  return (
    lowered.includes("help") ||
    lowered.includes("improve") ||
    lowered.includes("fix") ||
    lowered.includes("plan") ||
    lowered.includes("draft")
  );
}

function dedupeLines(values: Array<string | null>) {
  return [...new Set(values.filter(Boolean))];
}

function normalizeLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}
