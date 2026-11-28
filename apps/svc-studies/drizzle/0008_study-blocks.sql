CREATE TABLE "studies"."study_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" date NOT NULL,
	"time" text NOT NULL,
	"minutes" integer NOT NULL,
	"title" text NOT NULL,
	"step_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "study_blocks_date_idx" ON "studies"."study_blocks" USING btree ("date");