import type {
  ConceptDto,
  ConceptMapDto,
  LearningPath,
  PathStage,
  PathStep,
  StepProgressDto,
} from '@life-island/contracts';
import type {
  UiMapLegendItem,
  UiMapLink,
  UiMapNode,
} from '@life-island/design-system';

/*
 * The concept map tab's arithmetic: a colour per stage, the map's boxes and
 * arrows, the step to add to next, and the same map as text, step by step.
 */

const PALETTE = 6;

export interface PathStepRef {
  stage: PathStage;
  stageIndex: number;
  step: PathStep;
}

/** Every step of a path, in order, with its stage. */
export function pathSteps(path: LearningPath): PathStepRef[] {
  return path.stages.flatMap((stage, stageIndex) =>
    stage.steps.map((step) => ({ stage, stageIndex, step })),
  );
}

/** A stage's colour: the categorical palette in order, then "Other". */
export function stageColor(stageIndex: number | null): string {
  return stageIndex !== null && stageIndex < PALETTE
    ? `var(--viz-${stageIndex + 1})`
    : 'var(--viz-other)';
}

export interface MapPicture {
  nodes: UiMapNode[];
  links: UiMapLink[];
  legend: UiMapLegendItem[];
}

/** The boxes, arrows and legend of a map: each concept in its stage's colour. */
export function mapPicture(map: ConceptMapDto, path: LearningPath): MapPicture {
  const steps = new Map(pathSteps(path).map((ref) => [ref.step.id, ref]));
  const stages = new Set<number>();
  let general = false;
  const nodes = map.concepts.map((c) => {
    const ref = c.stepId ? steps.get(c.stepId) : undefined;
    if (ref) stages.add(ref.stageIndex);
    else general = true;
    return {
      id: c.id,
      label: c.name,
      color: stageColor(ref ? ref.stageIndex : null),
      title: [c.note, ref ? ref.step.title : null].filter(Boolean).join(' · '),
    };
  });
  const legend = [...stages]
    .sort((a, b) => a - b)
    .map((i) => ({ label: path.stages[i].title, color: stageColor(i) }));
  if (general)
    legend.push({ label: 'The whole path', color: stageColor(null) });
  return {
    nodes,
    links: map.links.map((l) => ({
      id: l.id,
      from: l.fromId,
      to: l.toId,
      label: l.label,
    })),
    legend,
  };
}

/**
 * The step you add to next: the one you are studying, else the first not
 * done, else the last one.
 */
export function focusStep(
  path: LearningPath,
  progress: readonly StepProgressDto[],
): string | null {
  const steps = pathSteps(path);
  const status = new Map(progress.map((p) => [p.stepId, p.status]));
  return (
    steps.find((s) => status.get(s.step.id) === 'doing')?.step.id ??
    steps.find((s) => status.get(s.step.id) !== 'done')?.step.id ??
    steps.at(-1)?.step.id ??
    null
  );
}

export interface MapSection {
  /** null: the concepts of the whole path. */
  step: PathStep | null;
  stage: PathStage | null;
  concepts: {
    concept: ConceptDto;
    /** Its links as sentences, where it is the first concept. */
    links: { id: string; text: string }[];
  }[];
}

/** The map as text: concepts by step in the path's order, each with its links. */
export function mapSections(
  map: ConceptMapDto,
  path: LearningPath,
): MapSection[] {
  const names = new Map(map.concepts.map((c) => [c.id, c.name]));
  const sentences = (c: ConceptDto) =>
    map.links
      .filter((l) => l.fromId === c.id && names.has(l.toId))
      .map((l) => ({
        id: l.id,
        text: `${c.name} ${l.label} ${names.get(l.toId)}`,
      }));
  const placed = new Set<string>();
  const sections: MapSection[] = [];
  for (const { stage, step } of pathSteps(path)) {
    const here = map.concepts.filter((c) => c.stepId === step.id);
    here.forEach((c) => placed.add(c.id));
    if (here.length)
      sections.push({
        step,
        stage,
        concepts: here.map((concept) => ({
          concept,
          links: sentences(concept),
        })),
      });
  }
  const rest = map.concepts.filter((c) => !placed.has(c.id));
  if (rest.length)
    sections.push({
      step: null,
      stage: null,
      concepts: rest.map((concept) => ({ concept, links: sentences(concept) })),
    });
  return sections;
}

/** The concepts a step added, to bring forward on the map. */
export function stepConcepts(map: ConceptMapDto, stepId: string): string[] {
  return map.concepts.filter((c) => c.stepId === stepId).map((c) => c.id);
}
