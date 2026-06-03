DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'topic_participant_role') THEN
        CREATE TYPE "topic_participant_role" AS ENUM ('host', 'collaborator', 'observer');
    END IF;
END $$;
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'topic_context_type') THEN
        CREATE TYPE "topic_context_type" AS ENUM ('topic', 'note');
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS "topic_participants" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "topic_id" uuid NOT NULL REFERENCES "public"."topics" ("id") ON DELETE cascade,
    "email" varchar(255) NOT NULL,
    "name" varchar(255),
    "role" "topic_participant_role" NOT NULL DEFAULT 'collaborator',
    "status" varchar(32) NOT NULL DEFAULT 'active',
    "added_by_user_id" uuid REFERENCES "public"."users" ("id") ON DELETE set null,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "topic_participants_topic_email_unique" ON "topic_participants" ("topic_id", "email");

CREATE TABLE IF NOT EXISTS "topic_contexts" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "topic_id" uuid NOT NULL REFERENCES "public"."topics" ("id") ON DELETE cascade,
    "reference_topic_id" uuid REFERENCES "public"."topics" ("id") ON DELETE set null,
    "note" text,
    "context_type" "topic_context_type" NOT NULL DEFAULT 'topic',
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
