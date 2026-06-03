import { z } from "zod";

export type ToolCategory =
  | "analysis"
  | "writing"
  | "research"
  | "utility"
  | "web"
  | "browser"
  | "file"
  | "terminal"
  | "memory"
  | "planning"
  | "github"
  | "integration";

export type ToolOrigin = "builtin" | "custom" | "legacy-skill";
export type ToolOutputMode = "text" | "structured";
export type ToolStatus = "active" | "archived";

export type ToolContext = {
  botId: string;
  botName: string;
  topicId?: string;
  topicTitle?: string;
  taskRunId?: string;
  userMessage?: string;
};

export type ToolResult = {
  summary: string;
  outputText: string;
  structuredOutput?: Record<string, unknown>;
};

export type ToolPromptHints = {
  whenToUse?: string;
  whenNotToUse?: string;
};

export interface ToolDefinition<TInput, TOutput extends ToolResult = ToolResult> {
  key: string;
  label: string;
  description: string;
  category: ToolCategory;
  origin: ToolOrigin;
  outputMode: ToolOutputMode;
  status: ToolStatus;
  toolsets: readonly string[];
  inputSchema: z.ZodType<TInput>;
  requiresEnv?: readonly string[];
  promptHints?: ToolPromptHints;
  isEnabled?(context: ToolContext): Promise<boolean> | boolean;
  run(context: ToolContext, input: TInput): Promise<TOutput> | TOutput;
}

export type ToolRegistryEntry = ToolDefinition<unknown, ToolResult>;

