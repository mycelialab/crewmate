import OpenAI from "openai";
import type {
  ChatCompletionAssistantMessageParam,
  ChatCompletionMessageParam,
  ChatCompletionMessageToolCall,
  ChatCompletionTool,
  ChatCompletionToolMessageParam,
} from "openai/resources/chat/completions";
import { env, hasOpenAiKey } from "@/lib/env";

const defaultModel = "gpt-5.4";

let client: OpenAI | null = null;

type GenerateTopicResponseInput = {
  botName: string;
  roleSummary: string;
  botIdentityMd?: string | null;
  botSoulMd?: string | null;
  topicTitle: string;
  topicGoal: string;
  topicConstraints?: string | null;
  transcript: string;
  latestUserMessage: string;
};

export type RuntimeToolDefinition = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type RuntimeToolCall = {
  callId: string;
  name: string;
  argumentsJson: string;
  parsedArguments: unknown;
};

export type RuntimeConversationMessage =
  | {
      role: "system" | "user";
      content: string;
    }
  | {
      role: "assistant";
      content: string;
      toolCalls?: RuntimeToolCall[];
    }
  | {
      role: "tool";
      toolCallId: string;
      toolName: string;
      content: string;
    };

export type RuntimeTurnResult = {
  source: "openai" | "fallback";
  api: "responses" | "chat_completions" | "fallback";
  model: string | null;
  responseId: string | null;
  outputText: string | null;
  toolCalls: RuntimeToolCall[];
  finishReason: "stop" | "tool_calls" | "fallback";
};

type GenerateTopicResponseResult =
  | {
      source: "openai";
      api: "responses" | "chat_completions";
      content: string;
      model: string;
      responseId: string;
    }
  | {
      source: "fallback";
      api: "fallback";
      content: string;
      model: null;
      responseId: null;
      note: string;
    };

export async function generateTopicResponse(
  input: GenerateTopicResponseInput,
): Promise<GenerateTopicResponseResult> {
  if (!hasOpenAiKey) {
    return {
      source: "fallback",
      api: "fallback",
      content: buildMissingApiKeyResponse(input.botName),
      model: null,
      responseId: null,
      note: "OPENAI_API_KEY is not configured.",
    };
  }

  const model = env.OPENAI_MODEL || defaultModel;
  const client = getClient();

  try {
    const response = await client.responses.create({
      model,
      instructions: buildInstructions(input),
      input: buildInput(input),
    });

    if (response.error) {
      throw new Error(response.error.message || "OpenAI Responses API returned an error.");
    }

    const content = await finalizeModelContent({
      client,
      model,
      draft: response.output_text,
    });

    if (!content) {
      throw new Error("OpenAI Responses API returned an empty response.");
    }

    return {
      source: "openai",
      api: "responses",
      content,
      model: response.model,
      responseId: response.id,
    };
  } catch (error) {
    if (!shouldFallbackToChatCompletions(error)) {
      throw error;
    }

    const completion = await client.chat.completions.create({
      model,
      messages: [
        {
          role: "system",
          content: buildInstructions(input),
        },
        {
          role: "user",
          content: buildInput(input),
        },
      ],
    });

    const content = await finalizeModelContent({
      client,
      model,
      draft: completion.choices[0]?.message?.content ?? "",
    });

    if (!content) {
      throw new Error("Chat Completions fallback returned an empty response.");
    }

    return {
      source: "openai",
      api: "chat_completions",
      content,
      model: completion.model,
      responseId: completion.id,
    };
  }
}

export async function runModelTurn(input: {
  instructions: string;
  messages: RuntimeConversationMessage[];
  tools: RuntimeToolDefinition[];
}) {
  if (!hasOpenAiKey) {
    return {
      source: "fallback",
      api: "fallback",
      model: null,
      responseId: null,
      outputText: "OPENAI_API_KEY is not configured.",
      toolCalls: [],
      finishReason: "fallback",
    } satisfies RuntimeTurnResult;
  }

  return runChatCompletionsTurn(input);
}

export function getRuntimeModelLabel() {
  return env.OPENAI_MODEL || defaultModel;
}

function getClient() {
  if (!client) {
    client = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      baseURL: env.OPENAI_BASE_URL || undefined,
    });
  }

  return client;
}

async function runChatCompletionsTurn(input: {
  instructions: string;
  messages: RuntimeConversationMessage[];
  tools: RuntimeToolDefinition[];
}) {
  const model = env.OPENAI_MODEL || defaultModel;
  const completion = await getClient().chat.completions.create({
    model,
    messages: mapRuntimeMessagesToChatMessages(input.messages, input.instructions),
    tools: mapRuntimeToolsToChatTools(input.tools),
    tool_choice: input.tools.length ? "auto" : undefined,
  });

  const message = completion.choices[0]?.message;
  const toolCalls = normalizeChatToolCalls(message?.tool_calls ?? []);

  if (toolCalls.length) {
    return {
      source: "openai",
      api: "chat_completions",
      model: completion.model,
      responseId: completion.id,
      outputText: message?.content?.trim() || null,
      toolCalls,
      finishReason: "tool_calls",
    } satisfies RuntimeTurnResult;
  }

  const outputText = await finalizeModelContent({
    client: getClient(),
    model,
    draft: message?.content ?? "",
  });

  return {
    source: "openai",
    api: "chat_completions",
    model: completion.model,
    responseId: completion.id,
    outputText: outputText || null,
    toolCalls: [],
    finishReason: "stop",
  } satisfies RuntimeTurnResult;
}

function buildInstructions(input: GenerateTopicResponseInput) {
  return [
    `You are ${input.botName}, an AI collaborator inside Crewmate.`,
    `Role summary: ${input.roleSummary}`,
    "Respond directly to the latest user request.",
    "Be concrete, useful, and concise.",
    "If context is missing, state the gap plainly instead of inventing details.",
    "Use markdown only when it improves readability.",
    "Return plain user-facing text only.",
    "Do not output tool calls, XML tags, pseudo-XML, JSON wrappers, or internal control syntax.",
    "Do not emit tags like <tool_call>, <invoke>, or similar provider-specific markup.",
    input.botIdentityMd?.trim() ? `Identity:\n${input.botIdentityMd}` : null,
    input.botSoulMd?.trim() ? `Working style:\n${input.botSoulMd}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildInput(input: GenerateTopicResponseInput) {
  const constraints = input.topicConstraints?.trim()
    ? input.topicConstraints
    : "None recorded.";

  return [
    `Topic: ${input.topicTitle}`,
    `Goal: ${input.topicGoal}`,
    `Constraints: ${constraints}`,
    "",
    "Recent conversation:",
    input.transcript,
    "",
    "Latest user request:",
    input.latestUserMessage,
  ].join("\n");
}

function buildMissingApiKeyResponse(botName: string) {
  return [
    `${botName} is ready to use the OpenAI Responses API, but no server-side API key is configured yet.`,
    "",
    "Set `OPENAI_API_KEY` to enable live model responses from this runtime path.",
  ].join("\n");
}

function shouldFallbackToChatCompletions(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();

  return (
    message.includes("responses api is experimental") ||
    message.includes("responses api") ||
    message.includes("not yet available")
  );
}

function mapRuntimeMessagesToChatMessages(
  messages: RuntimeConversationMessage[],
  instructions: string,
) {
  const result: ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: instructions,
    },
  ];

  for (const message of messages) {
    if (message.role === "tool") {
      const toolMessage: ChatCompletionToolMessageParam = {
        role: "tool",
        tool_call_id: message.toolCallId,
        content: message.content,
      };
      result.push(toolMessage);
      continue;
    }

    if (message.role === "assistant" && message.toolCalls?.length) {
      const assistantMessage: ChatCompletionAssistantMessageParam = {
        role: "assistant",
        content: message.content || null,
        tool_calls: message.toolCalls.map((toolCall) => ({
          id: toolCall.callId,
          type: "function",
          function: {
            name: toolCall.name,
            arguments: toolCall.argumentsJson,
          },
        })),
      };
      result.push(assistantMessage);
      continue;
    }

    result.push({
      role: message.role,
      content: message.content,
    });
  }

  return result;
}

function normalizeChatToolCalls(
  toolCalls: ChatCompletionMessageToolCall[],
) {
  return toolCalls.flatMap((toolCall) => {
    if (toolCall.type !== "function" || !toolCall.id || !toolCall.function?.name) {
      return [];
    }

    const argumentsJson = toolCall.function.arguments || "{}";

    return [
      {
        callId: toolCall.id,
        name: toolCall.function.name,
        argumentsJson,
        parsedArguments: safeParseJson(argumentsJson),
      } satisfies RuntimeToolCall,
    ];
  });
}

function mapRuntimeToolsToChatTools(tools: RuntimeToolDefinition[]): ChatCompletionTool[] {
  return tools.map((tool) => ({
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}

function safeParseJson(value: string) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function finalizeModelContent(input: {
  client: OpenAI;
  model: string;
  draft: string;
}) {
  const normalized = normalizeModelContent(input.draft);

  if (normalized) {
    return normalized;
  }

  const repaired = await input.client.chat.completions.create({
    model: input.model,
    messages: [
      {
        role: "system",
        content: [
          "Rewrite assistant drafts into plain user-facing markdown.",
          "Remove any tool-call markup, XML-like tags, internal control syntax, or provider protocol text.",
          "Keep only the substantive answer.",
          "If no substantive answer exists, reply with: I can continue this topic once I have enough context to answer directly.",
        ].join("\n"),
      },
      {
        role: "user",
        content: input.draft,
      },
    ],
  });

  return normalizeModelContent(repaired.choices[0]?.message?.content ?? "");
}

function normalizeModelContent(content: string) {
  const trimmed = content.trim();

  if (!trimmed) {
    return "";
  }

  if (!containsInternalMarkup(trimmed)) {
    return trimmed;
  }

  const stripped = trimmed
    .replace(/<invoke[\s\S]*?<\/invoke>/gi, "")
    .replace(/<\/?[^>]+>/g, "")
    .trim();

  if (!stripped || containsInternalMarkup(stripped)) {
    return "";
  }

  return stripped;
}

function containsInternalMarkup(content: string) {
  const lowered = content.toLowerCase();

  return (
    lowered.includes("<invoke") ||
    lowered.includes("</invoke>") ||
    /<\/?[a-z0-9:_-]+>/i.test(content)
  );
}
