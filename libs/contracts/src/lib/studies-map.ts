import { z } from 'zod';

/*
 * A concept map for each learning path: the ideas you met on its steps and
 * how they connect, grown one step at a time until it shows the whole topic.
 * It organises what you studied, it does not replace studying: a step's core
 * concepts join the map when you mark the step done, linked to the concepts
 * of the steps before it (the AI tool `studies.concept-map`, from the step and
 * your notes). You can add, link, edit and remove concepts yourself, and
 * rebuild a map from your completed steps. Any path has one, whatever its
 * topic.
 */

export const STUDY_CONCEPT_MAP_TOOL = 'studies.concept-map';

export const CONCEPT_NAME_MAX = 80;
export const CONCEPT_NOTE_MAX = 400;
export const CONCEPT_LINK_LABEL_MAX = 40;
/** What one save may add at most, so a draft cannot flood the map. */
export const CONCEPT_MERGE_MAX = { concepts: 30, links: 60 } as const;
/** What the draft proposes for one step at most. */
export const CONCEPT_DRAFT_MAX = { concepts: 8, links: 12 } as const;

/** Common ways two concepts relate, offered when you link them; any text works. */
export const CONCEPT_LINK_SUGGESTIONS = [
  'is part of',
  'is a kind of',
  'needs',
  'enables',
  'leads to',
  'contrasts with',
  'is measured by',
  'is an example of',
] as const;

export interface ConceptDto {
  id: string;
  pathId: string;
  /** The step you met it on; null for a concept of the whole path. */
  stepId: string | null;
  name: string;
  /** What it is, in your words. */
  note: string | null;
  /** Drafted by the concept map tool (you kept it). */
  ai: boolean;
  createdAt: string;
}

export interface ConceptLinkDto {
  id: string;
  fromId: string;
  toId: string;
  /** How the first relates to the second: "is part of", "enables". */
  label: string;
  ai: boolean;
}

export interface ConceptMapDto {
  pathId: string;
  concepts: ConceptDto[];
  links: ConceptLinkDto[];
  /** Whether the draft can run now (a key, its switch). */
  ai: boolean;
  /** Claude is adding a completed step's concepts, or rebuilding the map. */
  building: boolean;
}

/** Collapses spaces: the name as stored and shown. */
export function conceptName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Two names are one concept when they match ignoring case and spaces. */
export function conceptKey(name: string): string {
  return conceptName(name).toLowerCase();
}

const name = z
  .string()
  .transform(conceptName)
  .pipe(z.string().min(1).max(CONCEPT_NAME_MAX));
const note = z
  .string()
  .trim()
  .max(CONCEPT_NOTE_MAX)
  .nullish()
  .transform((v) => v || null);
const label = z
  .string()
  .transform(conceptName)
  .pipe(z.string().min(1).max(CONCEPT_LINK_LABEL_MAX));

/**
 * Adds concepts and links to a path's map, by name: a concept already on the
 * map is reused (its note filled in if it had none), so a link can join a new
 * concept to an old one. Used by "Add a concept" and by keeping a draft.
 */
export const conceptMergeRequestSchema = z.object({
  /** The step the new concepts come from. */
  stepId: z.string().min(1).max(200).nullish(),
  concepts: z
    .array(z.object({ name, note }))
    .max(CONCEPT_MERGE_MAX.concepts)
    .default([]),
  links: z
    .array(z.object({ from: name, to: name, label }))
    .max(CONCEPT_MERGE_MAX.links)
    .default([]),
  /** The items come from the draft. */
  ai: z.boolean().default(false),
});
export type ConceptMergeRequest = z.input<typeof conceptMergeRequestSchema>;
/** A save as the service reads it, after the checks. */
export type ConceptMerge = z.output<typeof conceptMergeRequestSchema>;

export const conceptUpdateRequestSchema = z.object({
  name,
  note,
  stepId: z.string().min(1).max(200).nullish(),
});
export type ConceptUpdateRequest = z.input<typeof conceptUpdateRequestSchema>;
export type ConceptUpdate = z.output<typeof conceptUpdateRequestSchema>;

/** What the concept map tool returns (structured output). */
export const conceptDraftOutputSchema = z.object({
  concepts: z.array(z.object({ name: z.string(), note: z.string() })),
  links: z.array(
    z.object({ from: z.string(), to: z.string(), label: z.string() }),
  ),
});
export type ConceptDraftOutput = z.infer<typeof conceptDraftOutputSchema>;

/** A draft for one step: new concepts, and links to new or existing ones. */
export interface ConceptDraftDto {
  stepId: string;
  concepts: { name: string; note: string }[];
  links: { from: string; to: string; label: string }[];
  model: string;
}
