import {
  AI_TOOLS,
  CONCEPT_DRAFT_MAX,
  conceptMergeRequestSchema,
  STUDY_CONCEPT_MAP_TOOL,
} from '@life-island/contracts';
import { describeConceptTool } from './concept-coach.js';
import { cleanDraft, draftInput, planMerge } from './concept-map.js';

const existing = [
  { id: 'a', nameKey: '4d framework', note: 'Four competencies.' },
  { id: 'b', nameKey: 'delegation', note: null },
];

describe('concept map', () => {
  it('reuses a name already on the map, whatever its case', () => {
    const plan = planMerge(existing, {
      concepts: [
        { name: 'Delegation', note: 'Deciding what the AI does.' },
        { name: 'Description', note: 'Telling it clearly.' },
        { name: '4D Framework', note: 'Overwritten?' },
      ],
      links: [],
    });
    expect(plan.add).toEqual([
      {
        name: 'Description',
        nameKey: 'description',
        note: 'Telling it clearly.',
      },
    ]);
    // Only a concept without a note gets one; a note you wrote stays.
    expect(plan.notes).toEqual([
      { id: 'b', note: 'Deciding what the AI does.' },
    ]);
  });

  it('adds the ends of a link that are not on the map, and keeps one link a pair', () => {
    const plan = planMerge(existing, {
      concepts: [],
      links: [
        { from: 'Discernment', to: '4D framework', label: 'is part of' },
        { from: 'discernment', to: '4d FRAMEWORK', label: 'belongs to' },
        { from: 'Delegation', to: 'delegation', label: 'is' },
      ],
    });
    expect(plan.add.map((c) => c.name)).toEqual(['Discernment']);
    expect(plan.links).toEqual([
      { fromKey: 'discernment', toKey: '4d framework', label: 'is part of' },
    ]);
  });

  it('keeps only new concepts from a draft, and links between known names', () => {
    const draft = cleanDraft(
      {
        concepts: [
          {
            name: '  Context   window ',
            note: ' What the model can read at once. ',
          },
          { name: 'delegation', note: 'Already there.' },
          ...Array.from({ length: 12 }, (_, i) => ({
            name: `Idea ${i}`,
            note: '',
          })),
        ],
        links: [
          { from: 'context window', to: 'Delegation', label: 'limits' },
          { from: 'Context window', to: 'Nowhere', label: 'needs' },
          { from: 'Delegation', to: 'delegation', label: 'is' },
          { from: 'context window', to: 'delegation', label: 'again' },
        ],
      },
      ['Delegation'],
    );
    expect(draft.concepts[0]).toEqual({
      name: 'Context window',
      note: 'What the model can read at once.',
    });
    expect(draft.concepts.map((c) => c.name)).not.toContain('delegation');
    expect(draft.concepts).toHaveLength(CONCEPT_DRAFT_MAX.concepts);
    // Named as the map names them; unknown ends and self-links are dropped.
    expect(draft.links).toEqual([
      { from: 'Context window', to: 'Delegation', label: 'limits' },
    ]);
  });

  it('shows the model the map it adds to', () => {
    expect(draftInput('Step: X', null, [])).toContain(
      'Empty: this is the first step.',
    );
    expect(draftInput('Step: X', ' mine ', ['A', 'B'])).toContain(
      '<notes>\nmine\n</notes>\n\n<map>\nA\nB\n</map>',
    );
  });

  it('checks a save: names trimmed, a blank name refused', () => {
    const ok = conceptMergeRequestSchema.parse({
      concepts: [{ name: '  Agency  mode ', note: '' }],
      links: [
        { from: 'Agency mode', to: 'Automation', label: ' contrasts  with ' },
      ],
    });
    expect(ok.concepts[0]).toEqual({ name: 'Agency mode', note: null });
    expect(ok.links[0].label).toBe('contrasts with');
    expect(ok.ai).toBe(false);
    expect(
      conceptMergeRequestSchema.safeParse({ concepts: [{ name: '   ' }] })
        .success,
    ).toBe(false);
  });

  it('is registered as an AI tool and described to Settings', () => {
    expect(AI_TOOLS.some((t) => t.id === STUDY_CONCEPT_MAP_TOOL)).toBe(true);
    expect(
      describeConceptTool({ coachModel: 'claude-sonnet-5-5' }, true).toolId,
    ).toBe(STUDY_CONCEPT_MAP_TOOL);
  });
});
