CREATE TYPE "public"."skill_category" AS ENUM('analysis', 'writing', 'research', 'utility');--> statement-breakpoint
CREATE TYPE "public"."skill_origin" AS ENUM('builtin', 'custom');--> statement-breakpoint
CREATE TYPE "public"."skill_output_mode" AS ENUM('text', 'structured');--> statement-breakpoint
CREATE TYPE "public"."skill_status" AS ENUM('active', 'archived');--> statement-breakpoint
CREATE TABLE "bot_skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bot_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar(120) NOT NULL,
	"label" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"category" "skill_category" NOT NULL,
	"origin" "skill_origin" DEFAULT 'builtin' NOT NULL,
	"output_mode" "skill_output_mode" DEFAULT 'structured' NOT NULL,
	"input_schema" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"config_schema" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "skill_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skills_key_unique" UNIQUE("key")
);
--> statement-breakpoint
ALTER TABLE "bot_skills" ADD CONSTRAINT "bot_skills_bot_id_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "public"."bots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bot_skills" ADD CONSTRAINT "bot_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bot_skills_bot_id_skill_id_unique" ON "bot_skills" USING btree ("bot_id","skill_id");