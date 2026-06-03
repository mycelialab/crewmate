CREATE TABLE IF NOT EXISTS "topic_routing_memories" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "topic_id" uuid NOT NULL REFERENCES "public"."topics" ("id") ON DELETE cascade,
    "phrase" text NOT NULL,
    "normalized_phrase" varchar(512) NOT NULL,
    "source" varchar(32) NOT NULL DEFAULT 'user_confirmed',
    "hit_count" integer NOT NULL DEFAULT 1,
    "last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "topic_routing_memories_topic_phrase_unique"
ON "topic_routing_memories" ("topic_id", "normalized_phrase");

CREATE INDEX IF NOT EXISTS "topic_routing_memories_phrase_idx"
ON "topic_routing_memories" ("normalized_phrase");
