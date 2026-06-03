import { z } from "zod";
import { type ToolDefinition } from "@/lib/tools/types";
import { searchDuckDuckGo } from "@/lib/tools/native/web-helpers";

const webSearchInputSchema = z.object({
  query: z.string().trim().min(1).max(500),
  maxResults: z.number().int().min(1).max(8).default(5),
});

export const webSearchTool: ToolDefinition<z.infer<typeof webSearchInputSchema>> = {
  key: "web_search",
  label: "Web Search",
  description: "Search the public web for relevant pages and return titles, URLs, and short snippets.",
  category: "web",
  origin: "builtin",
  outputMode: "structured",
  status: "active",
  toolsets: ["web", "research", "crewmate-core"],
  inputSchema: webSearchInputSchema,
  promptHints: {
    whenToUse: "you need external information, source discovery, or candidate URLs before extracting details",
    whenNotToUse: "the answer is already available from the topic context or you already have the exact URLs to read",
  },
  async run(_context, input) {
    const results = await searchDuckDuckGo(input.query, input.maxResults);

    return {
      summary: results.length
        ? `Found ${results.length} web result(s) for ${JSON.stringify(input.query)}.`
        : `Found no web results for ${JSON.stringify(input.query)}.`,
      outputText: results.length
        ? [
            `Search results for: ${input.query}`,
            "",
            ...results.map((result, index) => [
              `${index + 1}. ${result.title}`,
              `   URL: ${result.url}`,
              result.snippet ? `   Snippet: ${result.snippet}` : null,
            ].filter(Boolean).join("\n")),
          ].join("\n")
        : `No web results were found for: ${input.query}`,
      structuredOutput: {
        query: input.query,
        results,
      },
    };
  },
};
