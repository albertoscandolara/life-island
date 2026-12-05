DROP TABLE "studies"."focus_presets" CASCADE;--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" DROP COLUMN "rounds";--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" DROP COLUMN "planned_rounds";--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" DROP COLUMN "preset";--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" DROP COLUMN "started_at";--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" DROP COLUMN "intention";--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" DROP COLUMN "rating";