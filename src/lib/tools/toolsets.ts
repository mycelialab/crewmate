export const builtinToolsets = {
  web: [
    "web_search",
    "web_extract",
  ],
  analysis: [
    "topic-summary",
    "constraint-extractor",
    "task-decomposer",
    "reference-extractor",
  ],
  writing: [
    "structured-reply",
    "artifact-draft",
  ],
  research: [
    "research_brief",
    "web_search",
    "web_extract",
    "topic-summary",
    "reference-extractor",
    "task-decomposer",
  ],
  "crewmate-core": [
    "research_brief",
    "web_search",
    "web_extract",
    "topic-summary",
    "constraint-extractor",
    "task-decomposer",
    "reference-extractor",
    "structured-reply",
    "artifact-draft",
  ],
} as const;

export type BuiltinToolsetName = keyof typeof builtinToolsets;

export function resolveToolset(toolset: string) {
  return builtinToolsets[toolset as BuiltinToolsetName] ?? [];
}

export function listBuiltinToolsets() {
  return Object.entries(builtinToolsets).map(([key, toolKeys]) => ({
    key,
    toolKeys: [...toolKeys],
  }));
}
