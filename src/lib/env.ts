import { z } from "zod";

const envSchema = z.object({
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().optional(),
  CLERK_SECRET_KEY: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  CREWMATE_ENABLE_MOCK_DATA: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_BASE_URL: z.string().optional(),
  OPENAI_MODEL: z.string().optional(),
  OPENAI_EMBEDDING_MODEL: z.string().optional(),
  CREWMATE_PUBLIC_SIGNUP_ENABLED: z.string().optional(),
  CREWMATE_INVITED_EMAILS: z.string().optional(),
  CREWMATE_ADMIN_EMAILS: z.string().optional(),
  CREWMATE_INVITE_REDIRECT_URL: z.string().optional(),
  CLERK_WEBHOOK_SIGNING_SECRET: z.string().optional(),
  CREWMATE_DEV_LOCAL_AUTH: z.string().optional(),
});

const parsed = envSchema.parse({
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
  DATABASE_URL: process.env.DATABASE_URL,
  CREWMATE_ENABLE_MOCK_DATA: process.env.CREWMATE_ENABLE_MOCK_DATA,
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  OPENAI_BASE_URL: process.env.OPENAI_BASE_URL,
  OPENAI_MODEL: process.env.OPENAI_MODEL,
  OPENAI_EMBEDDING_MODEL: process.env.OPENAI_EMBEDDING_MODEL,
  CREWMATE_PUBLIC_SIGNUP_ENABLED: process.env.CREWMATE_PUBLIC_SIGNUP_ENABLED,
  CREWMATE_INVITED_EMAILS: process.env.CREWMATE_INVITED_EMAILS,
  CREWMATE_ADMIN_EMAILS: process.env.CREWMATE_ADMIN_EMAILS,
  CREWMATE_INVITE_REDIRECT_URL: process.env.CREWMATE_INVITE_REDIRECT_URL,
  CLERK_WEBHOOK_SIGNING_SECRET: process.env.CLERK_WEBHOOK_SIGNING_SECRET,
  CREWMATE_DEV_LOCAL_AUTH: process.env.CREWMATE_DEV_LOCAL_AUTH,
});

export const env = parsed;

export const hasClerkKeys = Boolean(
  env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && env.CLERK_SECRET_KEY,
);
export const isDevLocalAuthEnabled = env.CREWMATE_DEV_LOCAL_AUTH === "true";
export const isClerkActive = hasClerkKeys && !isDevLocalAuthEnabled;

export const hasDatabaseUrl = Boolean(env.DATABASE_URL);
export const isMockDataEnabled = env.CREWMATE_ENABLE_MOCK_DATA === "true";
export const hasOpenAiKey = Boolean(env.OPENAI_API_KEY);
export const isPublicSignupEnabled = env.CREWMATE_PUBLIC_SIGNUP_ENABLED === "true";

export function parseConfiguredEmails(value?: string) {
  return new Set(
    (value || "")
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}
