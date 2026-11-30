import {
  learningPath,
  LEARNING_PATHS,
  type ConceptDto,
  type ConceptMapDto,
  type LearningPath,
  type StepProgressDto,
} from '@life-island/contracts';
import {
  focusStep,
  mapPicture,
  mapSections,
  pathSteps,
  stageColor,
  stepConcepts,
} from './concept-map-view';

const path = learningPath('ai-coding', LEARNING_PATHS) as LearningPath;
const [first, second] = pathSteps(path);
const later = pathSteps(path).find((s) => s.stageIndex === 1);

const concept = (over: Partial<ConceptDto>): ConceptDto => ({
  id: 'c',
  pathId: 'ai-coding',
  stepId: null,
  name: 'Concept',
  note: null,
  ai: false,
  createdAt: '2026-11-29T18:00:00.000Z',
  ...over,
});

const map: ConceptMapDto = {
  pathId: 'ai-coding',
  ai: false,
  building: false,
  concepts: [
    concept({ id: 'a', name: '4D framework', stepId: first.step.id }),
    concept({
      id: 'b',
      name: 'Delegation',
      stepId: first.step.id,
      note: 'What the AI does.',
    }),
    concept({ id: 'c', name: 'Context window', stepId: later?.step.id }),
    concept({ id: 'd', name: 'Agents' }),
  ],
  links: [
    { id: 'l1', fromId: 'b', toId: 'a', label: 'is part of', ai: false },
    { id: 'l2', fromId: 'c', toId: 'd', label: 'limits', ai: true },
  ],
};

const progress = (stepId: string, status: StepProgressDto['status']) => ({
  stepId,
  status,
  startedOn: null,
  doneOn: null,
  notes: null,
  minutes: 0,
});

describe('concept map tab', () => {
  it('colours each concept by its stage, and lists the stages it uses', () => {
    const pic = mapPicture(map, path);
    expect(pic.nodes.map((n) => n.color)).toEqual([
      'var(--viz-1)',
      'var(--viz-1)',
      'var(--viz-2)',
      'var(--viz-other)',
    ]);
    expect(pic.nodes[1].title).toBe(`What the AI does. · ${first.step.title}`);
    expect(pic.legend.map((l) => l.label)).toEqual([
      path.stages[0].title,
      path.stages[1].title,
      'The whole path',
    ]);
    expect(pic.links[0]).toEqual({
      id: 'l1',
      from: 'b',
      to: 'a',
      label: 'is part of',
    });
    expect(stageColor(6)).toBe('var(--viz-other)');
  });

  it('lists the map as text, step by step in the path’s order', () => {
    const sections = mapSections(map, path);
    expect(sections.map((s) => s.step?.id ?? null)).toEqual([
      first.step.id,
      later?.step.id,
      null,
    ]);
    expect(sections[0].concepts[1].links).toEqual([
      { id: 'l1', text: 'Delegation is part of 4D framework' },
    ]);
    expect(stepConcepts(map, first.step.id)).toEqual(['a', 'b']);
  });

  it('adds to the step you are studying, else the first not done', () => {
    expect(focusStep(path, [])).toBe(first.step.id);
    expect(focusStep(path, [progress(first.step.id, 'done')])).toBe(
      second.step.id,
    );
    expect(
      focusStep(path, [
        progress(first.step.id, 'done'),
        progress(later?.step.id ?? '', 'doing'),
      ]),
    ).toBe(later?.step.id);
  });
});
