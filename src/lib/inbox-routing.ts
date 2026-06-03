import OpenAI from "openai";
import { env, hasOpenAiKey } from "@/lib/env";
import type { TopicRow } from "@/lib/data/read-models";
import { buildTopicRoutingProfile } from "@/lib/topic-routing-profile";

type TopicRoutingMemory = {
  topicId: string;
  phrase: string;
  normalizedPhrase: string;
  hitCount: number;
};

type MatchableTopic = Pick<
  TopicRow,
  "id" | "title" | "leadBotName" | "goal" | "preview" | "status" | "inboxSection" | "hasRunningTask"
>;

type TopicCandidate = {
  topicId: string;
  title: string;
  goal: string;
  preview: string;
  exactTitleHit: boolean;
  matchedAlias?: string;
  lexicalScore: number;
  semanticScore: number;
  score: number;
};

export type InboxRouteCandidate = {
  topicId: string;
  matchedAlias?: string;
  exactTitleHit?: boolean;
};

type LlmRoutingDecision = {
  decision?: "existing-topic" | "new-topic" | "ask-user";
  topicId?: string | null;
  candidateTopicIds?: string[];
  reason?: string;
  title?: string | null;
  confidence?: "high" | "medium" | "low";
};

export type InboxRouteDecision =
  | {
      kind: "existing-topic";
      topicId: string;
      reason: string;
      matchedAlias?: string;
    }
  | {
      kind: "new-topic";
      title: string;
      goal: string;
      reason: string;
    }
  | {
      kind: "ask-user";
      candidates: InboxRouteCandidate[];
      reason: string;
      draft: string;
      suggestedTitle: string;
    };

const semanticScoreWeight = 36;

let openAiClient: OpenAI | null = null;
const embeddingCache = new Map<string, number[]>();

export async function decideInboxRoute(
  text: string,
  topics: MatchableTopic[],
  memories: TopicRoutingMemory[] = [],
): Promise<InboxRouteDecision> {
  const lexicalShortlist = shortlistTopics(text, topics, memories);
  const semanticShortlist = await semanticShortlistTopics(text, topics);
  const mergedShortlist = mergeCandidates(lexicalShortlist, semanticShortlist);
  const semanticPool = buildSemanticCandidatePool(topics, mergedShortlist);
  const heuristicDecision = decideWithHeuristic(text, mergedShortlist);

  if (hasExplicitNewTopicIntent(text) && !hasExplicitContinuationIntent(text)) {
    return {
      kind: "new-topic",
      title: deriveTopicTitleFromInboxText(stripNewTopicIntent(text)),
      goal: stripNewTopicIntent(text).trim() || text.trim(),
      reason: "The user explicitly asked to start a new topic.",
    };
  }

  if (!hasOpenAiKey || !semanticPool.length) {
    return heuristicDecision;
  }

  try {
    const modelDecision = await decideWithLlm(text, semanticPool);

    if (modelDecision.kind === "existing-topic") {
      return modelDecision;
    }

    if (modelDecision.kind === "ask-user") {
      return modelDecision;
    }

    if (modelDecision.kind === "new-topic") {
      return {
        ...modelDecision,
        title: modelDecision.title || deriveTopicTitleFromInboxText(text),
        goal: text.trim(),
      };
    }
  } catch {
    return heuristicDecision;
  }

  return heuristicDecision;
}

export function shortlistTopics(text: string, topics: MatchableTopic[], memories: TopicRoutingMemory[] = []) {
  const normalizedText = normalizeForMatch(text);
  const compactText = compactForMatch(text);
  const memoryBonusByTopicId = getMemoryBonusByTopicId(normalizedText, memories);

  return topics
    .map((topic) => {
      const titleCompact = compactForMatch(topic.title);
      const exactTitleHit = Boolean(titleCompact && compactText.includes(titleCompact));
      const titleScore = exactTitleHit ? 100 : 0;
      const lexicalScore =
        titleScore +
        getOverlapScore(normalizedText, normalizeForMatch(topic.title)) * 8 +
        getOverlapScore(normalizedText, normalizeForMatch(topic.goal)) * 3 +
        getOverlapScore(normalizedText, normalizeForMatch(topic.preview)) * 2 +
        (memoryBonusByTopicId.get(topic.id)?.boost ?? 0);

      return {
        topicId: topic.id,
        title: topic.title,
        goal: topic.goal,
        preview: topic.preview,
        exactTitleHit,
        matchedAlias: memoryBonusByTopicId.get(topic.id)?.alias,
        lexicalScore,
        semanticScore: 0,
        score: lexicalScore,
      } satisfies TopicCandidate;
    })
    .filter((topic) => topic.score > 0)
    .sort(compareTopicCandidates)
    .slice(0, 6);
}

export async function semanticShortlistTopics(text: string, topics: MatchableTopic[]) {
  if (!hasOpenAiKey || !topics.length) {
    return [] satisfies TopicCandidate[];
  }

  try {
    const model = env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small";
    const topicProfiles = topics.map((topic) => buildTopicRoutingProfile(topic));
    const [queryEmbedding, ...topicEmbeddings] = await getEmbeddings([text, ...topicProfiles], model);

    if (!queryEmbedding || topicEmbeddings.length !== topics.length) {
      return [] satisfies TopicCandidate[];
    }

    return topics
      .map((topic, index) => {
        const semanticSimilarity = cosineSimilarity(queryEmbedding, topicEmbeddings[index] ?? []);
        const semanticScore = Number.isFinite(semanticSimilarity)
          ? Math.max(0, Math.min(1, semanticSimilarity))
          : 0;

        return {
          topicId: topic.id,
          title: topic.title,
          goal: topic.goal,
          preview: topic.preview,
          exactTitleHit: false,
          lexicalScore: 0,
          semanticScore,
          score: Math.round(semanticScore * semanticScoreWeight),
        } satisfies TopicCandidate;
      })
      .filter((topic) => topic.semanticScore > 0.15)
      .sort(compareTopicCandidates)
      .slice(0, 8);
  } catch {
    return [] satisfies TopicCandidate[];
  }
}

export function mergeCandidates(...candidateLists: TopicCandidate[][]) {
  const merged = new Map<string, TopicCandidate>();

  for (const candidateList of candidateLists) {
    for (const candidate of candidateList) {
      const existing = merged.get(candidate.topicId);

      if (!existing) {
        merged.set(candidate.topicId, { ...candidate });
        continue;
      }

      existing.exactTitleHit = existing.exactTitleHit || candidate.exactTitleHit;
      existing.matchedAlias = existing.matchedAlias ?? candidate.matchedAlias;
      existing.lexicalScore = Math.max(existing.lexicalScore, candidate.lexicalScore);
      existing.semanticScore = Math.max(existing.semanticScore, candidate.semanticScore);
      existing.score = existing.lexicalScore + Math.round(existing.semanticScore * semanticScoreWeight);
    }
  }

  return [...merged.values()].sort(compareTopicCandidates);
}

export function buildSemanticCandidatePool(topics: MatchableTopic[], shortlist: TopicCandidate[]) {
  const shortlistedIds = new Set(shortlist.map((topic) => topic.topicId));
  const recentTopics = topics
    .filter((topic) => !shortlistedIds.has(topic.id))
    .slice(0, 8)
    .map((topic) => ({
      topicId: topic.id,
      title: topic.title,
      goal: topic.goal,
      preview: topic.preview,
      exactTitleHit: false,
      matchedAlias: undefined,
      lexicalScore: 0,
      semanticScore: 0,
      score: 0,
    } satisfies TopicCandidate));

  return [...shortlist.slice(0, 8), ...recentTopics].slice(0, 12);
}

export function deriveTopicTitleFromInboxText(text: string) {
  const normalized = text.replace(/\s+/g, " ").trim();

  if (!normalized) {
    return "New topic";
  }

  const firstLine = normalized.split(/\r?\n/)[0]?.trim() ?? normalized;
  const firstClause = firstLine.split(/[。！？!?；;，,]/)[0]?.trim() ?? firstLine;
  const candidate = firstClause || normalized;

  if (candidate.length <= 72) {
    return candidate;
  }

  return `${candidate.slice(0, 69)}...`;
}

function decideWithHeuristic(text: string, shortlist: TopicCandidate[]): InboxRouteDecision {
  const best = shortlist[0];
  const second = shortlist[1];

  if (best?.exactTitleHit) {
    return {
      kind: "existing-topic",
      topicId: best.topicId,
      reason: `Matched existing topic by strong title hit: ${best.title}.`,
      matchedAlias: best.matchedAlias,
    };
  }

  if (best && second && best.score >= 24 && second.score >= 20 && best.score - second.score <= 5) {
    return {
      kind: "ask-user",
      candidates: buildInboxRouteCandidates([best, second]),
      reason: "I found more than one plausible topic and need you to disambiguate.",
      draft: text,
      suggestedTitle: deriveTopicTitleFromInboxText(text),
    };
  }

  if (best && second && best.semanticScore >= 0.6 && second.semanticScore >= 0.6 && best.score - second.score <= 24) {
    return {
      kind: "ask-user",
      candidates: buildInboxRouteCandidates([best, second]),
      reason: "Two semantically strong topics are both plausible, so I need you to choose the right thread.",
      draft: text,
      suggestedTitle: deriveTopicTitleFromInboxText(text),
    };
  }

  if (best && (best.lexicalScore >= 10 || best.semanticScore >= 0.72 || best.score >= 24)) {
    return {
      kind: "existing-topic",
      topicId: best.topicId,
      reason: best.matchedAlias
        ? `Matched alias “${best.matchedAlias}” for ${best.title}.`
        : `Best local semantic match: ${best.title}.`,
      matchedAlias: best.matchedAlias,
    };
  }

  return {
    kind: "new-topic",
    title: deriveTopicTitleFromInboxText(text),
    goal: text.trim(),
    reason: "No existing topic matched strongly enough, so this should start a new thread.",
  };
}

async function decideWithLlm(text: string, candidates: TopicCandidate[]) {
  const completion = await getOpenAiClient().chat.completions.create({
    model: env.OPENAI_MODEL || "gpt-5.4",
    messages: [
      {
        role: "system",
        content: [
          "You route Inbox requests into an existing Crewmate topic, a new topic, or a user-confirmation branch.",
          "Prefer reusing an existing topic when the request is clearly a continuation of ongoing work.",
          "Use semantic meaning, not just word overlap.",
          "Lexical score represents literal overlap. Semantic score represents embedding similarity.",
          "If multiple topics seem plausible and you cannot confidently pick one, ask the user to choose.",
          "If the user request looks like a continuation of a project or thread, prefer existing-topic over creating a new topic.",
          "Only choose new-topic when none of the candidates semantically fit.",
          "If the user explicitly asks to start a new topic, respect that unless they also clearly request continuation.",
          "Return strict JSON only.",
          "JSON shape: {\"decision\":\"existing-topic\"|\"new-topic\"|\"ask-user\",\"topicId\":string|null,\"candidateTopicIds\":string[],\"reason\":string,\"title\":string|null,\"confidence\":\"high\"|\"medium\"|\"low\"}",
        ].join("\n"),
      },
      {
        role: "user",
        content: [
          `Inbox request:\n${text}`,
          "",
          "Candidate topics:",
          ...candidates.map(
            (topic, index) =>
              `${index + 1}. id=${topic.topicId}\ntitle=${topic.title}\ngoal=${topic.goal}\npreview=${topic.preview}\nexact_title_hit=${topic.exactTitleHit}\nlexical_score=${topic.lexicalScore}\nsemantic_score=${topic.semanticScore.toFixed(4)}\nblended_score=${topic.score}`,
          ),
        ].join("\n\n"),
      },
    ],
    response_format: { type: "json_object" },
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  const parsed = safeParseJson(raw) as LlmRoutingDecision | null;

  if (!parsed?.decision) {
    throw new Error("Invalid LLM routing response.");
  }

  const validIds = new Set(candidates.map((topic) => topic.topicId));
  const candidateTopicIds = (parsed.candidateTopicIds || []).filter((topicId) => validIds.has(topicId)).slice(0, 3);

  if (
    parsed.decision === "existing-topic" &&
    parsed.topicId &&
    validIds.has(parsed.topicId) &&
    parsed.confidence === "high"
  ) {
    return {
      kind: "existing-topic" as const,
      topicId: parsed.topicId,
      reason: parsed.reason || "The model determined this request belongs in an existing topic.",
      matchedAlias: candidates.find((candidate) => candidate.topicId === parsed.topicId)?.matchedAlias,
    };
  }

  if (
    parsed.decision === "existing-topic" &&
    parsed.topicId &&
    validIds.has(parsed.topicId) &&
    parsed.confidence !== "high"
  ) {
    const fallbackCandidates = [parsed.topicId, ...candidateTopicIds.filter((topicId) => topicId !== parsed.topicId)]
      .map((topicId) => candidates.find((candidate) => candidate.topicId === topicId))
      .filter((candidate): candidate is TopicCandidate => Boolean(candidate))
      .slice(0, 3);

    return {
      kind: "ask-user" as const,
      candidates: buildInboxRouteCandidates(fallbackCandidates),
      reason:
        parsed.reason || "A likely existing topic was found, but the model is not confident enough to route without confirmation.",
      draft: text,
      suggestedTitle: parsed.title?.trim() || deriveTopicTitleFromInboxText(text),
    };
  }

  if (parsed.decision === "ask-user") {
    if (!candidateTopicIds.length) {
      throw new Error("LLM asked user without valid candidates.");
    }

    return {
      kind: "ask-user" as const,
      candidates: buildInboxRouteCandidates(
        candidateTopicIds
          .map((topicId) => candidates.find((candidate) => candidate.topicId === topicId))
          .filter((candidate): candidate is TopicCandidate => Boolean(candidate)),
      ),
      reason: parsed.reason || "More than one topic looks relevant, so user confirmation is needed.",
      draft: text,
      suggestedTitle: parsed.title?.trim() || deriveTopicTitleFromInboxText(text),
    };
  }

  if (parsed.decision === "new-topic") {
    return {
      kind: "new-topic" as const,
      title: parsed.title?.trim() || deriveTopicTitleFromInboxText(text),
      goal: text.trim(),
      reason: parsed.reason || "The model determined this request should start a new topic.",
    };
  }

  throw new Error("Unsupported LLM routing decision.");
}

async function getEmbeddings(
  items: Array<string | ReturnType<typeof buildTopicRoutingProfile>>,
  model: string,
) {
  const normalizedItems = items.map((item) => normalizeEmbeddingItem(item));
  const uniqueItems = [...new Map(normalizedItems.map((item) => [item.cacheKey, item])).values()];
  const missingItems = uniqueItems.filter((item) => item.input && !embeddingCache.has(item.cacheKey));

  if (missingItems.length) {
    const response = await getOpenAiClient().embeddings.create({
      model,
      input: missingItems.map((item) => item.input),
    });

    response.data.forEach((item, index) => {
      const target = missingItems[index];
      if (target) {
        embeddingCache.set(target.cacheKey, item.embedding);
      }
    });
  }

  return normalizedItems.map((item) => embeddingCache.get(item.cacheKey) ?? []);
}

function cosineSimilarity(left: number[], right: number[]) {
  if (!left.length || !right.length || left.length !== right.length) {
    return 0;
  }

  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;

  for (let index = 0; index < left.length; index += 1) {
    const leftValue = left[index] ?? 0;
    const rightValue = right[index] ?? 0;
    dot += leftValue * rightValue;
    leftMagnitude += leftValue * leftValue;
    rightMagnitude += rightValue * rightValue;
  }

  if (!leftMagnitude || !rightMagnitude) {
    return 0;
  }

  return dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
}

function compareTopicCandidates(left: TopicCandidate, right: TopicCandidate) {
  return right.score - left.score || right.lexicalScore - left.lexicalScore || right.semanticScore - left.semanticScore;
}

function getOpenAiClient() {
  if (!openAiClient) {
    openAiClient = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      baseURL: env.OPENAI_BASE_URL || undefined,
    });
  }

  return openAiClient;
}

function normalizeForMatch(value: string) {
  return value
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactForMatch(value: string) {
  return normalizeForMatch(value).replace(/\s+/g, "");
}

function getOverlapScore(left: string, right: string) {
  if (!left || !right) {
    return 0;
  }

  const leftBigrams = getBigrams(left);
  const rightBigrams = getBigrams(right);
  let matches = 0;

  for (const bigram of leftBigrams) {
    if (rightBigrams.has(bigram)) {
      matches += 1;
    }
  }

  return matches;
}

function getBigrams(value: string) {
  const compact = value.replace(/\s+/g, "");

  if (compact.length < 2) {
    return new Set(compact ? [compact] : []);
  }

  const bigrams = new Set<string>();
  for (let index = 0; index < compact.length - 1; index += 1) {
    bigrams.add(compact.slice(index, index + 2));
  }

  return bigrams;
}

function safeParseJson(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function buildInboxRouteCandidates(candidates: TopicCandidate[]): InboxRouteCandidate[] {
  return candidates.slice(0, 3).map((candidate) => ({
    topicId: candidate.topicId,
    matchedAlias: candidate.matchedAlias,
    exactTitleHit: candidate.exactTitleHit || undefined,
  }));
}

function hasExplicitNewTopicIntent(text: string) {
  const normalized = text.toLowerCase();
  return (
    normalized.includes("新开一个topic") ||
    normalized.includes("新开一个 topic") ||
    normalized.includes("新建一个topic") ||
    normalized.includes("新建一个 topic") ||
    normalized.includes("开个新topic") ||
    normalized.includes("开个新 topic") ||
    normalized.includes("start a new topic") ||
    normalized.includes("create a new topic") ||
    normalized.includes("new topic")
  );
}

function hasExplicitContinuationIntent(text: string) {
  const normalized = text.toLowerCase();
  return (
    normalized.includes("继续") ||
    normalized.includes("接着") ||
    normalized.includes("延续") ||
    normalized.includes("上次") ||
    normalized.includes("之前") ||
    normalized.includes("那个topic") ||
    normalized.includes("那个 topic") ||
    normalized.includes("existing topic") ||
    normalized.includes("continue")
  );
}

function stripNewTopicIntent(text: string) {
  return text
    .replace(/新开一个\s*topic/gi, "")
    .replace(/新建一个\s*topic/gi, "")
    .replace(/开个新\s*topic/gi, "")
    .replace(/start a new topic/gi, "")
    .replace(/create a new topic/gi, "")
    .replace(/new topic/gi, "")
    .replace(/^[，,。.!！?？\s]+|[，,。.!！?？\s]+$/gu, "")
    .trim();
}

function getMemoryBonusByTopicId(normalizedText: string, memories: TopicRoutingMemory[]) {
  const memoryBonusByTopicId = new Map<string, { boost: number; alias?: string }>();

  for (const memory of memories) {
    const normalizedMemory = memory.normalizedPhrase;

    if (!normalizedMemory) {
      continue;
    }

    const directHit = normalizedText.includes(normalizedMemory) || normalizedMemory.includes(normalizedText);
    const overlapBonus = getOverlapScore(normalizedText, normalizedMemory);
    const boost = directHit ? 120 + Math.min(memory.hitCount, 5) * 12 : overlapBonus >= 4 ? 16 + overlapBonus * 2 : 0;

    if (!boost) {
      continue;
    }

    const existing = memoryBonusByTopicId.get(memory.topicId);
    if (!existing || boost > existing.boost) {
      memoryBonusByTopicId.set(memory.topicId, {
        boost,
        alias: memory.phrase,
      });
    }
  }

  return memoryBonusByTopicId;
}

function normalizeEmbeddingItem(item: string | ReturnType<typeof buildTopicRoutingProfile>) {
  if (typeof item === "string") {
    const input = item.trim();
    return {
      cacheKey: `query:${input}`,
      input,
    };
  }

  return {
    cacheKey: `topic:${item.topicId}:${stableHash(item.text)}`,
    input: item.text,
  };
}

function stableHash(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  return hash.toString(16);
}
