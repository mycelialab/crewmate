export type SearchResult = {
  title: string;
  url: string;
  snippet: string;
};

export type ExtractedWebPage = {
  url: string;
  title: string | null;
  contentType: string;
  content: string;
};

export async function searchDuckDuckGo(query: string, maxResults: number): Promise<SearchResult[]> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; CrewmateBot/1.0; +https://crewmate.local)",
      },
    });

    if (!response.ok) {
      throw new Error(`Search request failed with status ${response.status}.`);
    }

    const html = await response.text();

    if (looksLikeDuckDuckGoBotChallenge(html)) {
      throw new Error("DuckDuckGo returned a bot challenge.");
    }

    const results = extractSearchResults(html).slice(0, maxResults);

    if (results.length) {
      return dedupeByUrl(results);
    }
  } catch {
  }

  return searchBingRss(query, maxResults);
}

export async function extractWebPage(url: string, maxChars: number): Promise<ExtractedWebPage> {
  try {
    const response = await fetch(url, {
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; CrewmateBot/1.0; +https://crewmate.local)",
        accept: "text/html,application/xhtml+xml,application/xml,text/plain;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
    });

    if (!response.ok) {
      throw new Error(`Extraction request failed with status ${response.status}.`);
    }

    const contentType = response.headers.get("content-type") || "";
    const raw = await response.text();
    const finalUrl = response.url || url;

    if (looksLikeProtectionPage(raw)) {
      throw new Error("The page is protected by an anti-bot or JavaScript challenge.");
    }

    if (contentType.includes("text/plain") || !looksLikeHtml(raw)) {
      return {
        url: finalUrl,
        title: null,
        contentType,
        content: truncateText(normalizeWhitespace(raw), maxChars),
      };
    }

    const title = decodeHtml(raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim() || null;
    const mainHtml = extractMainHtml(raw);
    const content = truncateText(htmlToReadableMarkdown(mainHtml), maxChars);

    if (content.trim().length < 200) {
      throw new Error("Direct fetch returned too little readable content.");
    }

    return {
      url: finalUrl,
      title,
      contentType,
      content,
    };
  } catch {
    return extractViaJinaReader(url, maxChars);
  }
}

async function searchBingRss(query: string, maxResults: number): Promise<SearchResult[]> {
  const url = `https://www.bing.com/search?format=rss&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; CrewmateBot/1.0; +https://crewmate.local)",
      accept: "application/rss+xml,application/xml,text/xml;q=0.9,*/*;q=0.8",
    },
    redirect: "follow",
  });

  if (!response.ok) {
    throw new Error(`Search fallback request failed with status ${response.status}.`);
  }

  const xml = await response.text();
  return dedupeByUrl(extractBingRssResults(xml)).slice(0, maxResults);
}

async function extractViaJinaReader(url: string, maxChars: number): Promise<ExtractedWebPage> {
  const readerUrl = `https://r.jina.ai/http://${url.replace(/^https?:\/\//, "")}`;
  const response = await fetch(readerUrl, {
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; CrewmateBot/1.0; +https://crewmate.local)",
      accept: "text/plain,text/markdown;q=0.9,*/*;q=0.8",
    },
    redirect: "follow",
  });

  if (!response.ok) {
    throw new Error(`Reader extraction request failed with status ${response.status}.`);
  }

  const raw = await response.text();
  const parsed = parseJinaReaderResponse(raw, url);

  return {
    url: parsed.url,
    title: parsed.title,
    contentType: "text/markdown",
    content: truncateText(parsed.content, maxChars),
  };
}

function extractSearchResults(html: string): SearchResult[] {
  const blocks = html.split(/<div class="result(?:\s|\")/i).slice(1);

  return blocks.flatMap((block) => {
    const hrefMatch = block.match(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);

    if (!hrefMatch) {
      return [];
    }

    const rawUrl = decodeHtml(stripTags(hrefMatch[1] || "")).trim();
    const title = decodeHtml(stripTags(hrefMatch[2] || "")).trim();
    const snippetMatch = block.match(/<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/div>/i);
    const snippet = decodeHtml(stripTags(snippetMatch?.[1] || snippetMatch?.[2] || "")).trim();
    const normalizedUrl = unwrapDuckDuckGoRedirect(rawUrl);

    if (!normalizedUrl || !title) {
      return [];
    }

    return [{ title, url: normalizedUrl, snippet }];
  });
}

function unwrapDuckDuckGoRedirect(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl, "https://html.duckduckgo.com");
    const candidate = parsed.searchParams.get("uddg");

    if (candidate) {
      return decodeURIComponent(candidate);
    }

    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return rawUrl.startsWith("http") ? rawUrl : "";
  }

  return rawUrl;
}

function extractBingRssResults(xml: string): SearchResult[] {
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];

  return items.flatMap((match) => {
    const block = match[1] || "";
    const title = decodeHtml((block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || "").trim());
    const url = decodeHtml((block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || "").trim());
    const snippet = decodeHtml(stripTags(block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || "").trim());

    if (!title || !url) {
      return [];
    }

    return [{ title, url, snippet }];
  });
}

function parseJinaReaderResponse(raw: string, fallbackUrl: string) {
  const title = raw.match(/^Title:\s*(.+)$/m)?.[1]?.trim() || null;
  const sourceUrl = raw.match(/^URL Source:\s*(.+)$/m)?.[1]?.trim() || fallbackUrl;
  const markdownIndex = raw.indexOf("Markdown Content:");
  const content = markdownIndex >= 0
    ? raw.slice(markdownIndex + "Markdown Content:".length).trim()
    : raw.trim();

  return {
    title,
    url: sourceUrl,
    content: normalizeWhitespace(content),
  };
}

function looksLikeDuckDuckGoBotChallenge(html: string) {
  return html.includes("Unfortunately, bots use DuckDuckGo too") || html.includes("anomaly-modal__title");
}

function looksLikeProtectionPage(html: string) {
  const lowered = html.toLowerCase();
  return (
    lowered.includes("just a moment") ||
    lowered.includes("enable javascript and cookies to continue") ||
    lowered.includes("cf-challenge") ||
    lowered.includes("challenge-platform")
  );
}

function looksLikeHtml(value: string) {
  return /<html|<body|<article|<main|<div/i.test(value);
}

function extractMainHtml(html: string) {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");

  const match = cleaned.match(/<(main|article)[^>]*>([\s\S]*?)<\/\1>/i);

  if (match?.[2]) {
    return match[2];
  }

  const bodyMatch = cleaned.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return bodyMatch?.[1] || cleaned;
}

function htmlToReadableMarkdown(html: string) {
  return truncateSections(
    decodeHtml(
      html
        .replace(/<(h1|h2|h3|h4|h5|h6)[^>]*>([\s\S]*?)<\/\1>/gi, (_, tag, text) => {
          const level = Number(tag.slice(1));
          return `\n\n${"#".repeat(Math.max(1, Math.min(level, 6)))} ${stripTags(text)}\n\n`;
        })
        .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, text) => `\n- ${stripTags(text)}`)
        .replace(/<(p|div|section|article|blockquote|pre)[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag, text) => `\n\n${stripTags(text)}\n\n`)
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, " "),
    ),
  );
}

function stripTags(value: string) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeHtml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function normalizeWhitespace(value: string) {
  return value.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").replace(/[ \t]+/g, " ").trim();
}

function truncateSections(value: string) {
  return normalizeWhitespace(value)
    .split("\n")
    .filter((line, index, lines) => {
      if (!line.trim()) {
        return lines[index - 1]?.trim() !== "";
      }

      return true;
    })
    .join("\n");
}

function truncateText(value: string, maxChars: number) {
  if (value.length <= maxChars) {
    return value;
  }

  return `${value.slice(0, maxChars).trimEnd()}\n\n[truncated to ${maxChars} characters]`;
}

function dedupeByUrl(results: SearchResult[]) {
  const seen = new Set<string>();
  return results.filter((result) => {
    const normalized = result.url.trim();

    if (!normalized || seen.has(normalized)) {
      return false;
    }

    seen.add(normalized);
    return true;
  });
}
