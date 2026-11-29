CREATE TABLE "studies"."focus_presets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"emoji" text DEFAULT '🍅' NOT NULL,
	"focus" integer NOT NULL,
	"short_break" integer NOT NULL,
	"long_break" integer NOT NULL,
	"rounds" integer NOT NULL,
	"long_every" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" ADD COLUMN "rounds" integer;--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" ADD COLUMN "planned_rounds" integer;--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" ADD COLUMN "preset" text;--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" ADD COLUMN "intention" text;--> statement-breakpoint
ALTER TABLE "studies"."study_sessions" ADD COLUMN "rating" integer;