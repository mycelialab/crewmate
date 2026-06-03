import { z } from "zod";

export type SkillCategory = "analysis" | "writing" | "research" | "utility";
export type SkillOrigin = "builtin" | "custom";
export type SkillOutputMode = "text" | "structured";
export type SkillStatus = "active" | "archived";

export type SkillContext = {
  botId: string;
  botName: string;
  topicId?: string;
  topicTitle?: string;
  taskRunId?: string;
  userMessage?: string;
};

export type SkillResult = {
  summary: string;
  outputText: string;
  structuredOutput?: Record<string, unknown>;
};

export interface SkillDefinition<TInput, TOutput extends SkillResult = SkillResult> {
  key: string;
  label: string;
  description: string;
  category: SkillCategory;
  origin: SkillOrigin;
  outputMode: SkillOutputMode;
  status: SkillStatus;
  inputSchema: z.ZodType<TInput>;
  configSchema: z.ZodType<Record<string, unknown>>;
  run(context: SkillContext, input: TInput): Promise<TOutput> | TOutput;
}

export type SkillRegistryEntry = SkillDefinition<unknown, SkillResult>;
