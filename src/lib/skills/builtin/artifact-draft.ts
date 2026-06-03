import { z } from "zod";
import { type SkillDefinition } from "@/lib/skills/types";

const artifactTypeSchema = z.enum(["brief", "plan", "spec", "summary"]);

const artifactDraftInputSchema = z.object({
  artifactType: artifactTypeSchema,
  subject: z.string().min(1),
  goal: z.string().optional(),
  constraints: z.array(z.string().min(1)).default([]),
  requiredSections: z.array(z.string().min(1)).default([]),
});

export const artifactDraftSkill: SkillDefinition<z.infer<typeof artifactDraftInputSchema>> = {
  key: "artifact-draft",
  label: "Artifact Draft",
  description: "Generate a structured first draft for a brief, plan, spec, or summary without inventing missing facts.",
  category: "writing",
  origin: "builtin",
  outputMode: "structured",
  status: "active",
  inputSchema: artifactDraftInputSchema,
  configSchema: z.object({}),
  run(_context, input) {
    const sections = resolveSections(input.artifactType, input.requiredSections);
    const normalizedConstraints = input.constraints.map(normalizeLine).filter(Boolean);
    const draft = [
      `# ${titleCase(input.artifactType)} Draft: ${normalizeLine(input.subject)}`,
      "",
      input.goal ? `Goal: ${normalizeLine(input.goal)}` : "Goal: [Confirm the primary outcome.]",
      normalizedConstraints.length
        ? `Constraints: ${normalizedConstraints.join("; ")}`
        : "Constraints: [No explicit constraints supplied.]",
      "",
      ...sections.flatMap((section) => [
        `## ${section}`,
        sectionPrompt(section, input.artifactType),
        "",
      ]),
    ].join("\n");

    return {
      summary: `Generated a ${input.artifactType} draft with ${sections.length} section(s).`,
      outputText: draft.trim(),
      structuredOutput: {
        artifactType: input.artifactType,
        subject: normalizeLine(input.subject),
        goal: input.goal ? normalizeLine(input.goal) : null,
        constraints: normalizedConstraints,
        sections,
      },
    };
  },
};

function resolveSections(
  artifactType: z.infer<typeof artifactTypeSchema>,
  requiredSections: string[],
) {
  const defaultSections: Record<z.infer<typeof artifactTypeSchema>, string[]> = {
    brief: ["Context", "Objective", "Audience", "Key Points", "Open Questions"],
    plan: ["Objective", "Scope", "Workstreams", "Milestones", "Risks", "Next Steps"],
    spec: ["Overview", "Requirements", "Constraints", "Approach", "Risks", "Open Questions"],
    summary: ["Overview", "Key Findings", "Implications", "Next Steps"],
  };

  return dedupe(requiredSections.length ? requiredSections.map(titleCase) : defaultSections[artifactType]);
}

function sectionPrompt(section: string, artifactType: z.infer<typeof artifactTypeSchema>) {
  const prompts: Record<string, string> = {
    Context: "State the background in 2-4 concrete sentences.",
    Objective: "Define the intended outcome and how success will be judged.",
    Audience: "Name the primary reader or stakeholder group.",
    "Key Points": "List the main points that must be communicated.",
    Overview: "Summarize the subject without assuming unstated facts.",
    Requirements: "List explicit requirements and note any missing ones.",
    Constraints: "Record non-negotiable constraints and dependencies.",
    Approach: "Describe the proposed approach or structure.",
    Workstreams: "Break the work into clear tracks or phases.",
    Milestones: "List the main checkpoints in order.",
    Risks: "Capture the main delivery or quality risks.",
    Implications: "Explain why the findings matter.",
    "Next Steps": "State the immediate follow-up actions.",
    "Open Questions": "List unresolved questions that block confidence.",
    Scope: artifactType === "plan" ? "Define what is in scope and what is explicitly out of scope." : "Describe the intended coverage boundary.",
  };

  return prompts[section] ?? "Add concrete content here and flag any assumptions.";
}

function dedupe(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function normalizeLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function titleCase(value: string) {
  return value
    .split(/[\s-_]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
