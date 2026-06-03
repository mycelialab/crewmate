import { z } from "zod";
import { type SkillDefinition } from "@/lib/skills/types";

const referenceExtractorInputSchema = z.object({
  text: z.string().min(1),
});

export const referenceExtractorSkill: SkillDefinition<z.infer<typeof referenceExtractorInputSchema>> = {
  key: "reference-extractor",
  label: "Reference Extractor",
  description: "Extract links, file paths, ticket IDs, quoted items, and other concrete references from free text.",
  category: "research",
  origin: "builtin",
  outputMode: "structured",
  status: "active",
  inputSchema: referenceExtractorInputSchema,
  configSchema: z.object({}),
  run(_context, input) {
    const text = input.text;
    const urls = uniqueMatches(text, /https?:\/\/[^\s)]+/g);
    const filePaths = uniqueMatches(text, /(?:^|[\s(])([A-Za-z0-9_./-]+\.[A-Za-z0-9]+)(?=$|[\s),])/gm, 1);
    const ticketIds = uniqueMatches(text, /\b[A-Z]{2,10}-\d{1,6}\b/g);
    const quotedItems = uniqueMatches(text, /"([^"\n]+)"|'([^'\n]+)'|`([^`\n]+)`/g, [1, 2, 3]);
    const headings = extractHeadings(text);

    const references = [
      ...urls.map((value) => ({ type: "url", value })),
      ...filePaths.map((value) => ({ type: "file", value })),
      ...ticketIds.map((value) => ({ type: "ticket", value })),
      ...quotedItems.map((value) => ({ type: "quoted", value })),
      ...headings.map((value) => ({ type: "heading", value })),
    ];

    return {
      summary: `Extracted ${references.length} reference(s) from the text.`,
      outputText: references.length
        ? references.map((reference) => `- [${reference.type}] ${reference.value}`).join("\n")
        : "No concrete references found.",
      structuredOutput: {
        referenceCount: references.length,
        references,
      },
    };
  },
};

function extractHeadings(text: string) {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const headingLike = lines.filter((line) => /^#{1,6}\s+/.test(line) || /^[A-Z][A-Za-z0-9 /-]{2,60}:$/.test(line));
  return [...new Set(headingLike.map((line) => line.replace(/^#{1,6}\s+/, "").replace(/:$/, "").trim()))];
}

function uniqueMatches(text: string, pattern: RegExp, group?: number | number[]) {
  const matches = [...text.matchAll(pattern)].map((match) => {
    if (Array.isArray(group)) {
      return group.map((index) => match[index]).find(Boolean) ?? "";
    }

    return group === undefined ? match[0] : (match[group] ?? "");
  });

  return [...new Set(matches.map((value) => value.trim()).filter(Boolean))];
}
