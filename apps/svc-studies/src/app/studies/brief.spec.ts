import { LEARNING_PATHS, weekOf } from '@life-island/contracts';
import { briefItems, briefRequest } from './brief.js';
import { describeWeeklyBrief } from './weekly-brief.js';

const ai = LEARNING_PATHS.find((p) => p.id === 'ai-coding')!;

describe('weekly brief', () => {
  it('covers the week from its Monday', () => {
    expect(weekOf('2026-11-28')).toBe('2026-11-23');
    expect(weekOf('2026-11-23')).toBe('2026-11-23');
    expect(weekOf('2026-11-29')).toBe('2026-11-23');
  });

  it('asks about each path you follow, at the stage you are on', () => {
    const done = new Set(ai.stages[0].steps.map((s) => s.id));
    const text = briefRequest({ today: '2026-11-28', paths: [ai], done });
    expect(text).toContain('- ai-coding: Agentic engineering (AI engineering)');
    expect(text).toContain('On: Coding agents every day');
    expect(text).toContain('ai-coding.daily.claude-code');
    expect(text).not.toContain('ai-coding.foundations.prompting');
  });

  it('keeps only addresses the search saw, and steps and paths you have', () => {
    const items = briefItems(
      {
        items: [
          {
            kind: 'release',
            pathId: 'nope',
            title: 'Claude Code 3',
            whatChanged: 'Background agents.',
            why: 'You run agents daily.',
            url: 'https://example.com/seen',
            action: 'Run one task in the background.',
            stepId: 'ai-coding.daily.workflows',
          },
          {
            kind: 'tool',
            pathId: 'ai-coding',
            title: 'Invented',
            whatChanged: 'Something.',
            why: 'Why.',
            url: 'https://example.com/invented',
            action: 'Try it.',
            stepId: 'ai-coding.nope.nope',
          },
          {
            kind: 'model',
            pathId: null,
            title: '',
            whatChanged: 'Empty title is dropped.',
            why: '',
            url: null,
            action: 'x',
            stepId: null,
          },
        ],
      },
      'Found https://example.com/seen.',
      [ai],
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      url: 'https://example.com/seen',
      stepId: 'ai-coding.daily.workflows',
      pathId: 'ai-coding',
    });
    expect(items[1]).toMatchObject({
      url: null,
      stepId: null,
      pathId: 'ai-coding',
    });
  });

  it('describes itself to Settings', () => {
    const [tool] = describeWeeklyBrief(
      { coachModel: 'claude-sonnet-5-5' },
      true,
    );
    expect(tool.toolId).toBe('studies.weekly-brief');
  });
});
