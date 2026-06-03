import { z } from "zod";
import { type SkillDefinition } from "@/lib/skills/types";

const constraintExtractorInputSchema = z.object({
  text: z.string().min(1),
});

const constraintPattern = /\b(must|should|avoid|never|do not|don't|required|without)\b/i;

export const constraintExtractorSkill: SkillDefinition<z.infer<typeof constraintExtractorInputSchema>> =
  {
    key: "constraint-extractor",
    label: "Constraint Extractor",
    description: "Extract simple constraint-like statements from free text.",
    category: "analysis",
    origin: "builtin",
    outputMode: "structured",
    status: "active",
    inputSchema: constraintExtractorInputSchema,
    configSchema: z.object({}),
    run(_context, input) {
      const lines = splitSentences(input.text);
      const constraints = lines.filter((line) => constraintPattern.test(line));

      return {
        summary: `Found ${constraints.length} constraint-like statement(s).`,
        outputText: constraints.length
          ? constraints.map((constraint) => `- ${constraint}`).join("\n")
          : "No explicit constraints found.",
        structuredOutput: {
          sourceText: input.text,
          constraints,
        },
      };
    },
  };

function splitSentences(text: string) {
  return text
    .split(/[\n.]+/)
    .map((line) => line.trim())
    .filter(Boolean);
}
