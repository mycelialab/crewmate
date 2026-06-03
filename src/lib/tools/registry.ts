import {
  artifactDraftSkill,
  constraintExtractorSkill,
  referenceExtractorSkill,
  structuredReplySkill,
  taskDecomposerSkill,
  topicSummarySkill,
} from "@/lib/skills/registry";
import { researchBriefTool } from "@/lib/tools/native/research-brief";
import { webExtractTool } from "@/lib/tools/native/web-extract";
import { webSearchTool } from "@/lib/tools/native/web-search";
import { type ToolDefinition, type ToolRegistryEntry } from "@/lib/tools/types";

const builtinNativeTools = [
  researchBriefTool,
  webSearchTool,
  webExtractTool,
] satisfies readonly ToolRegistryEntry[];

const legacySkillTools = [
  wrapLegacySkillTool(topicSummarySkill, {
    toolsets: ["analysis", "research", "crewmate-core"],
    promptHints: {
      whenToUse: "you need a compact recap of the recent topic transcript before answering",
      whenNotToUse: "the recent transcript is already short and you can answer directly",
    },
  }),
  wrapLegacySkillTool(constraintExtractorSkill, {
    toolsets: ["analysis", "crewmate-core"],
    promptHints: {
      whenToUse: "you need to pull explicit requirements, prohibitions, or boundaries from text",
      whenNotToUse: "constraints are already explicit and few enough to cite directly",
    },
  }),
  wrapLegacySkillTool(taskDecomposerSkill, {
    toolsets: ["analysis", "research", "crewmate-core"],
    promptHints: {
      whenToUse: "the user needs an ordered plan, steps, dependencies, or risks",
      whenNotToUse: "the user asked for a simple answer rather than a plan",
    },
  }),
  wrapLegacySkillTool(referenceExtractorSkill, {
    toolsets: ["analysis", "research", "crewmate-core"],
    promptHints: {
      whenToUse: "you need concrete references such as links, file paths, quoted strings, headings, or ticket IDs",
      whenNotToUse: "there are no likely concrete references to extract",
    },
  }),
  wrapLegacySkillTool(structuredReplySkill, {
    toolsets: ["writing", "crewmate-core"],
    promptHints: {
      whenToUse: "you need a response outline with a clear structure and stated constraints",
      whenNotToUse: "the final answer can be written directly without an intermediate outline",
    },
  }),
  wrapLegacySkillTool(artifactDraftSkill, {
    toolsets: ["writing", "crewmate-core"],
    promptHints: {
      whenToUse: "the answer should include a first-pass brief, plan, spec, or summary draft",
      whenNotToUse: "the user did not ask for a draftable artifact or the missing context is too severe",
    },
  }),
] satisfies readonly ToolRegistryEntry[];

const toolRegistry = new Map<string, ToolRegistryEntry>(
  [...builtinNativeTools, ...legacySkillTools].map((tool) => [tool.key, tool]),
);

export const builtinTools = [...builtinNativeTools, ...legacySkillTools] satisfies readonly ToolRegistryEntry[];

export function listBuiltinTools() {
  return builtinTools.slice();
}

export function getToolDefinition(key: string) {
  return toolRegistry.get(key) ?? null;
}

export function hasToolDefinition(key: string) {
  return toolRegistry.has(key);
}

export function getToolKeys() {
  return [...toolRegistry.keys()];
}

function wrapLegacySkillTool<TInput, TOutput extends { summary: string; outputText: string; structuredOutput?: Record<string, unknown> }>(
  skill: {
    key: string;
    label: string;
    description: string;
    category: "analysis" | "writing" | "research" | "utility";
    outputMode: "text" | "structured";
    status: "active" | "archived";
    inputSchema: ToolDefinition<TInput, TOutput>["inputSchema"];
    run: ToolDefinition<TInput, TOutput>["run"];
  },
  input: {
    toolsets: readonly string[];
    promptHints?: ToolDefinition<TInput, TOutput>["promptHints"];
  },
): ToolDefinition<TInput, TOutput> {
  return {
    key: skill.key,
    label: skill.label,
    description: skill.description,
    category: skill.category,
    origin: "legacy-skill",
    outputMode: skill.outputMode,
    status: skill.status,
    toolsets: input.toolsets,
    inputSchema: skill.inputSchema,
    promptHints: input.promptHints,
    run: skill.run,
  };
}
