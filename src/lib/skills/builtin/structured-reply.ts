import { z } from "zod";
import { type SkillDefinition } from "@/lib/skills/types";

const structuredReplyInputSchema = z.object({
  request: z.string().min(1),
  tone: z.string().optional(),
  constraints: z.array(z.string()).default([]),
});

export const structuredReplySkill: SkillDefinition<z.infer<typeof structuredReplyInputSchema>> = {
  key: "structured-reply",
  label: "Structured Reply",
  description: "Draft a structured reply outline for a request.",
  category: "writing",
  origin: "builtin",
  outputMode: "structured",
  status: "active",
  inputSchema: structuredReplyInputSchema,
  configSchema: z.object({}),
  run(_context, input) {
    const tone = input.tone?.trim() || "direct";
    const constraints = input.constraints.length
      ? input.constraints.map((item) => `- ${item}`).join("\n")
      : "- None provided";

    return {
      summary: `Drafted a structured reply for the request.`,
      outputText: [
        `Structured reply draft`,
        `Tone: ${tone}`,
        "",
        `Request: ${input.request}`,
        "",
        "Constraints:",
        constraints,
        "",
        "Suggested response structure:",
        "1. Acknowledge the request",
        "2. State the next step",
        "3. Include any missing context or assumptions",
      ].join("\n"),
      structuredOutput: {
        tone,
        request: input.request,
        constraints: input.constraints,
      },
    };
  },
};
