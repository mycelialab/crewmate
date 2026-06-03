import { artifactDraftSkill } from "@/lib/skills/builtin/artifact-draft";
import { constraintExtractorSkill } from "@/lib/skills/builtin/constraint-extractor";
import { referenceExtractorSkill } from "@/lib/skills/builtin/reference-extractor";
import { structuredReplySkill } from "@/lib/skills/builtin/structured-reply";
import { taskDecomposerSkill } from "@/lib/skills/builtin/task-decomposer";
import { topicSummarySkill } from "@/lib/skills/builtin/topic-summary";
import { type SkillDefinition, type SkillRegistryEntry } from "@/lib/skills/types";

export {
  artifactDraftSkill,
  constraintExtractorSkill,
  referenceExtractorSkill,
  structuredReplySkill,
  taskDecomposerSkill,
  topicSummarySkill,
};

export const builtinSkills = [
  topicSummarySkill,
  constraintExtractorSkill,
  taskDecomposerSkill,
  referenceExtractorSkill,
  structuredReplySkill,
  artifactDraftSkill,
] satisfies readonly SkillRegistryEntry[];

const skillRegistry = new Map<string, SkillRegistryEntry>(
  builtinSkills.map((skill) => [skill.key, skill]),
);

export function listBuiltinSkills() {
  return builtinSkills.slice();
}

export function getSkillDefinition(key: string) {
  return skillRegistry.get(key) ?? null;
}

export function hasSkillDefinition(key: string) {
  return skillRegistry.has(key);
}

export function getSkillKeys() {
  return [...skillRegistry.keys()];
}

export function defineSkill<TInput, TOutput extends { summary: string; outputText: string; structuredOutput?: Record<string, unknown> }>(
  definition: SkillDefinition<TInput, TOutput>,
) {
  return definition;
}
