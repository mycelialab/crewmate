import { z } from "zod";
import { type SkillDefinition } from "@/lib/skills/types";

const topicSummaryInputSchema = z.object({
  topicTitle: z.string().min(1),
  goal: z.string().optional(),
  messages: z.array(z.string().min(1)).default([]),
  maxMessages: z.number().int().positive().max(10).default(5),
});

export const topicSummarySkill: SkillDefinition<z.infer<typeof topicSummaryInputSchema>> = {
  key: "topic-summary",
  label: "Topic Summary",
  description: "Condense recent topic messages into a short, readable summary.",
  category: "analysis",
  origin: "builtin",
  outputMode: "structured",
  status: "active",
  inputSchema: topicSummaryInputSchema,
  configSchema: z.object({}),
  run(_context, input) {
    const recentMessages = input.messages.slice(-input.maxMessages);
    const bulletLines = recentMessages.map((message) => `- ${trimLine(message)}`);
    const goalLine = input.goal ? `Goal: ${input.goal}` : null;

    return {
      summary: `Summarized ${recentMessages.length} message(s) for ${input.topicTitle}.`,
      outputText: [
        `Topic summary for ${input.topicTitle}`,
        goalLine,
        "",
        recentMessages.length ? bulletLines.join("\n") : "No messages available yet.",
      ]
        .filter(Boolean)
        .join("\n"),
      structuredOutput: {
        topicTitle: input.topicTitle,
        goal: input.goal ?? null,
        messageCount: recentMessages.length,
        messages: recentMessages,
      },
    };
  },
};

function trimLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}
