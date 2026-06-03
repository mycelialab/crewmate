CREATE TYPE "public"."access_invite_status" AS ENUM('pending', 'accepted', 'revoked', 'expired');--> statement-breakpoint
ALTER TABLE "access_invites" ADD COLUMN "accepted_user_id" uuid;--> statement-breakpoint
ALTER TABLE "access_invites" ADD COLUMN "clerk_invitation_id" varchar(255);--> statement-breakpoint
ALTER TABLE "access_invites" ADD COLUMN "clerk_invitation_status" "access_invite_status";--> statement-breakpoint
ALTER TABLE "access_invites" ADD COLUMN "clerk_invitation_created_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "access_invites" ADD COLUMN "clerk_invitation_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "access_invites" ADD COLUMN "accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "access_invites" ADD COLUMN "last_authenticated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "access_invites" ADD CONSTRAINT "access_invites_accepted_user_id_users_id_fk" FOREIGN KEY ("accepted_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;