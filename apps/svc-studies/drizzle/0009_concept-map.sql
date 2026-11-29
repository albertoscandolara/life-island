CREATE TABLE "studies"."concept_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"path_id" text NOT NULL,
	"from_id" uuid NOT NULL,
	"to_id" uuid NOT NULL,
	"label" text NOT NULL,
	"ai" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studies"."concepts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"path_id" text NOT NULL,
	"step_id" text,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"note" text,
	"ai" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "studies"."concept_links" ADD CONSTRAINT "concept_links_from_id_concepts_id_fk" FOREIGN KEY ("from_id") REFERENCES "studies"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studies"."concept_links" ADD CONSTRAINT "concept_links_to_id_concepts_id_fk" FOREIGN KEY ("to_id") REFERENCES "studies"."concepts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "concept_links_pair_idx" ON "studies"."concept_links" USING btree ("from_id","to_id");--> statement-breakpoint
CREATE INDEX "concept_links_path_idx" ON "studies"."concept_links" USING btree ("path_id");--> statement-breakpoint
CREATE UNIQUE INDEX "concepts_path_name_idx" ON "studies"."concepts" USING btree ("path_id","name_key");