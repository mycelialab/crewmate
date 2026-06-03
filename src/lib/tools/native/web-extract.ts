import { z } from "zod";
import { type ToolDefinition } from "@/lib/tools/types";
import { extractWebPage } from "@/lib/tools/native/web-helpers";

const webExtractInputSchema = z.object({
  url: z.url().max(2000),
  maxChars: z.number().int().min(1000).max(20000).default(12000),
});

export const webExtractTool: ToolDefinition<z.infer<typeof webExtractInputSchema>> = {
  key: "web_extract",
  label: "Web Extract",
  description: "Fetch a web page or document URL and extract the readable title and body text.",
  category: "web",
  origin: "builtin",
  outputMode: "structured",
  status: "active",
  toolsets: ["web", "research", "crewmate-core"],
  inputSchema: webExtractInputSchema,
  promptHints: {
    whenToUse: "you already have a relevant URL and need the readable content, evidence, or citations from it",
    whenNotToUse: "you still need to discover candidate sources or the request can be answered without external pages",
  },
  async run(_context, input) {
    const extracted = await extractWebPage(input.url, input.maxChars);

    return {
      summary: `Extracted readable content from ${input.url}.`,
      outputText: [
        `Source: ${extracted.url}`,
        extracted.title ? `Title: ${extracted.title}` : null,
        "",
        extracted.content || "No readable content was extracted.",
      ].filter(Boolean).join("\n"),
      structuredOutput: extracted,
    };
  },
};
