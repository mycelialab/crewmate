import { z } from "zod";
import { type ToolDefinition } from "@/lib/tools/types";
import { extractWebPage, searchDuckDuckGo } from "@/lib/tools/native/web-helpers";

const researchBriefInputSchema = z.object({
  query: z.string().trim().min(3).max(500),
  maxResults: z.number().int().min(3).max(8).default(5),
  maxSources: z.number().int().min(1).max(4).default(3),
  maxCharsPerSource: z.number().int().min(1200).max(12000).default(4000),
});

export const researchBriefTool: ToolDefinition<z.infer<typeof researchBriefInputSchema>> = {
  key: "research_brief",
  label: "Research Brief",
  description: "Search the public web, extract the most relevant pages, and return citation-ready research packets for synthesis.",
  category: "research",
  origin: "builtin",
  outputMode: "structured",
  status: "active",
  toolsets: ["research", "crewmate-core"],
  inputSchema: researchBriefInputSchema,
  promptHints: {
    whenToUse: "the user asks for external web research, source-backed findings, comparisons, or citations",
    whenNotToUse: "you already have the exact URL to read, or no external research is needed",
  },
  async run(_context, input) {
    const searchResults = await collectSearchResults(input.query, input.maxResults);
    const extractedSources: Array<{
      url: string;
      title: string | null;
      contentType: string;
      content: string;
      searchTitle: string;
      searchSnippet: string;
    }> = [];
    const extractionFailures: Array<{ url: string; reason: string }> = [];

    for (const result of searchResults) {
      if (extractedSources.length >= input.maxSources) {
        break;
      }

      try {
        const extracted = await extractWebPage(result.url, input.maxCharsPerSource);

        if (!extracted.content.trim()) {
          extractionFailures.push({
            url: result.url,
            reason: "No readable content was extracted.",
          });
          continue;
        }

        extractedSources.push({
          ...extracted,
          searchTitle: result.title,
          searchSnippet: result.snippet,
        });
      } catch (error) {
        extractionFailures.push({
          url: result.url,
          reason: error instanceof Error ? error.message : "Unknown extraction failure.",
        });
      }
    }

    const outputText = buildResearchBriefOutput({
      query: input.query,
      searchResults,
      extractedSources,
      extractionFailures,
    });

    return {
      summary: extractedSources.length
        ? `Built a citation-ready research brief from ${extractedSources.length} extracted source(s).`
        : `Found search results for ${JSON.stringify(input.query)}, but no pages were extracted successfully.`,
      outputText,
      structuredOutput: {
        query: input.query,
        searchResults,
        sources: extractedSources.map((source) => ({
          url: source.url,
          title: source.title || source.searchTitle,
          searchSnippet: source.searchSnippet,
          contentType: source.contentType,
          content: source.content,
          kind: "extracted-page",
        })),
        extractionFailures,
      },
    };
  },
};

function buildResearchBriefOutput(input: {
  query: string;
  searchResults: Array<{ title: string; url: string; snippet: string }>;
  extractedSources: Array<{
    url: string;
    title: string | null;
    contentType: string;
    content: string;
    searchTitle: string;
    searchSnippet: string;
  }>;
  extractionFailures: Array<{ url: string; reason: string }>;
}) {
  const packets = input.extractedSources.length
    ? input.extractedSources.flatMap((source, index) => [
        `Source packet ${index + 1}`,
        `Title: ${source.title || source.searchTitle}`,
        `URL: ${source.url}`,
        source.searchSnippet ? `Why it looks relevant: ${source.searchSnippet}` : null,
        "Readable content:",
        source.content,
        "",
      ].filter(Boolean))
    : [
        "No pages were extracted successfully.",
      ];

  const fallbackSearchResults = !input.extractedSources.length && input.searchResults.length
    ? [
        "Fallback search results:",
        ...input.searchResults.map((result, index) => [
          `${index + 1}. ${result.title}`,
          `   URL: ${result.url}`,
          result.snippet ? `   Snippet: ${result.snippet}` : null,
        ].filter(Boolean).join("\n")),
        "",
        "These are discovery results only. Treat them as weaker evidence than extracted page content.",
      ]
    : [];

  const failureBlock = input.extractionFailures.length
    ? [
        "",
        "Extraction gaps:",
        ...input.extractionFailures.map((failure) => `- ${failure.url}: ${failure.reason}`),
      ]
    : [];

  return [
    `Research brief for: ${input.query}`,
    "",
    "Use the source packets below to answer the user. Prefer facts grounded in extracted page content over search snippets.",
    "If you cite these findings, use the source IDs attached separately to this tool result.",
    "",
    ...packets,
    ...fallbackSearchResults,
    ...failureBlock,
  ].join("\n");
}

async function collectSearchResults(query: string, maxResults: number) {
  const candidateQueries = buildSearchQueries(query);
  const results: Array<{ title: string; url: string; snippet: string }> = [];
  const seen = new Set<string>();

  for (const candidateQuery of candidateQueries) {
    const candidateResults = await searchDuckDuckGo(candidateQuery, maxResults);

    for (const result of candidateResults) {
      if (seen.has(result.url)) {
        continue;
      }

      seen.add(result.url);
      results.push(result);

      if (results.length >= maxResults) {
        return results;
      }
    }
  }

  return results
    .sort((left, right) => scoreSearchResult(right, query) - scoreSearchResult(left, query))
    .slice(0, maxResults);
}

function buildSearchQueries(query: string) {
  const normalized = query.replace(/\s+/g, " ").trim();
  const simplified = normalized
    .replace(/\b(20\d{2}|19\d{2})\b/g, " ")
    .replace(/\b(recent|latest|newest|current|today|this week|this month)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const subject = simplified
    .replace(/\b(blog|post|posts|news|announcement|announcements|release|releases)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  return [...new Set([
    normalized,
    simplified || null,
    subject && /(blog|post|posts)/i.test(normalized) ? `${subject} news` : null,
    subject && /(recent|latest|newest|current)/i.test(normalized) ? `${subject} news` : null,
    subject && /(news|announcement|release)/i.test(normalized) ? `${subject} news` : null,
    subject && /(blog|post|posts|news|announcement|release)/i.test(normalized) ? `${subject} blog` : null,
  ].filter((value): value is string => Boolean(value)))];
}

function scoreSearchResult(
  result: { title: string; url: string; snippet: string },
  query: string,
) {
  const haystack = `${result.title} ${result.url} ${result.snippet}`.toLowerCase();
  const url = result.url.toLowerCase();
  const title = result.title.toLowerCase();
  const queryText = query.toLowerCase();
  const tokens = queryText.split(/[^a-z0-9]+/).filter((token) => token.length >= 3);
  let score = 0;

  for (const token of tokens) {
    if (haystack.includes(token)) {
      score += 2;
    }
  }

  if (/(official|blog|post|news|announcement|release|recent|latest)/i.test(query)) {
    if (url.includes("openai.com")) {
      score += 50;
    }

    if (title.includes("openai") && (title.includes("news") || title.includes("blog"))) {
      score += 20;
    }

    if (url.includes("/news") || url.includes("/blog") || url.includes("/index/")) {
      score += 18;
    }
  }

  if (url.includes("reddit.com") || url.includes("news.ycombinator.com") || url.includes("quora.com")) {
    score -= 25;
  }

  return score;
}
