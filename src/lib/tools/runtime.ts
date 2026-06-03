import { getToolDefinition, listBuiltinTools } from "@/lib/tools/registry";
import { resolveToolset } from "@/lib/tools/toolsets";

export type RuntimeEnabledTool = {
  key: string;
  label: string;
  description: string;
  outputMode: "text" | "structured";
  toolsets: readonly string[];
  promptHints?: {
    whenToUse?: string;
    whenNotToUse?: string;
  };
  definition: NonNullable<ReturnType<typeof getToolDefinition>>;
};

export function buildRuntimeEnabledTools(input?: {
  toolKeys?: string[];
  toolsets?: string[];
}) {
  const requestedToolKeys = input?.toolKeys?.length
    ? new Set<string>(input.toolKeys)
    : null;
  const requestedToolsetKeys = input?.toolsets?.length
    ? new Set<string>(input.toolsets.flatMap((toolset) => resolveToolset(toolset)))
    : null;

  return listBuiltinTools()
    .filter((tool) => {
      if (requestedToolKeys?.has(tool.key)) {
        return true;
      }

      if (requestedToolsetKeys?.has(tool.key)) {
        return true;
      }

      if (!requestedToolKeys && !requestedToolsetKeys) {
        return true;
      }

      return false;
    })
    .map((tool) => ({
      key: tool.key,
      label: tool.label,
      description: tool.description,
      outputMode: tool.outputMode,
      toolsets: tool.toolsets,
      promptHints: tool.promptHints,
      definition: tool,
    })) satisfies RuntimeEnabledTool[];
}
