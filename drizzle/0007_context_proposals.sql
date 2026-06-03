ALTER TABLE "topic_contexts"
ADD COLUMN IF NOT EXISTS "status" varchar(32) NOT NULL DEFAULT 'approved';
