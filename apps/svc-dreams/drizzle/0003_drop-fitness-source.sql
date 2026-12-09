-- Fitness is no longer an area of the island, so a dream can no longer read it:
-- drop it from the areas each dream reads. The dream's own area of life
-- ("Body and sport") is kept.
UPDATE "dreams"."dreams" SET "context_areas" = "context_areas" - 'fitness' WHERE "context_areas" @> '["fitness"]'::jsonb;
