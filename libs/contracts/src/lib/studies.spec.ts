import { appSetting, isKnownSettingKey, requireAiTool } from './settings.js';
import {
  certificationRequestSchema,
  checkpointProofRequestSchema,
  pathLevels,
  courseRequestSchema,
  STUDY_IDLE_DAYS_SETTING,
  STUDY_WEEKLY_GOAL_SETTING,
  studyReminderSettingKey,
  studySessionRequestSchema,
  trainingPlatformRequestSchema,
  TRAINING_PLATFORM_PRESETS,
} from './studies.js';
import {
  LEARNING_PATHS,
  pathHours,
  pathOfStep,
  pathStep,
  pathSteps,
} from './studies-paths.js';

describe('learning paths', () => {
  it('have unique ids, and every step id starts with its path and stage', () => {
    const paths = LEARNING_PATHS.map((p) => p.id);
    expect(new Set(paths).size).toBe(paths.length);
    const steps: string[] = [];
    for (const path of LEARNING_PATHS)
      for (const stage of path.stages)
        for (const step of stage.steps) {
          expect(step.id.startsWith(`${path.id}.${stage.id}.`)).toBe(true);
          steps.push(step.id);
        }
    expect(new Set(steps).size).toBe(steps.length);
  });

  it('split AI in two topics, with deep paths climbing every level', () => {
    const byTopic = (topic: string) =>
      LEARNING_PATHS.filter((p) => p.topic === topic).map((p) => p.id);
    expect(byTopic('ai')).toEqual(['ai-coding', 'agent-systems']);
    expect(byTopic('ai-internals')).toEqual(['ai-theory']);
    for (const id of ['ai-coding', 'ai-theory']) {
      const path = LEARNING_PATHS.find((p) => p.id === id)!;
      expect(path.stages.map((s) => s.level)).toContain('foundations');
      expect(path.stages.map((s) => s.level)).toContain('expert');
      expect(pathSteps(path).length).toBeGreaterThanOrEqual(24);
      for (const stage of path.stages) expect(stage.checkpoint).toBeTruthy();
    }
    // The step that moved (migration 0004 carries your progress over).
    expect(pathOfStep('ai-theory.assistant.sampling')?.id).toBe('ai-theory');
    expect(pathStep('ai-coding.foundations.llm-basics')).toBeUndefined();
  });

  it('go deep on agent systems: a hands-on Life Island exercise and primary sources at every stage', () => {
    const path = LEARNING_PATHS.find((p) => p.id === 'agent-systems')!;
    expect(path.stages.map((s) => s.id)).toEqual([
      'loop',
      'context',
      'skills',
      'guardrails',
      'orchestration',
      'background',
      'mcp',
      'evals',
      'capstone',
    ]);
    expect(new Set(path.stages.map((s) => s.level))).toEqual(
      new Set(['foundations', 'working', 'professional', 'expert']),
    );
    for (const stage of path.stages) {
      expect(stage.checkpoint).toBeTruthy();
      expect(stage.steps.some((s) => s.kind !== 'learn')).toBe(true);
      expect(
        stage.steps.some((s) => /Life Island/.test(s.detail + stage.goal)),
      ).toBe(true);
    }
    expect(path.sources).toContain('code.claude.com');
    expect(path.sources).toContain('modelcontextprotocol.io');
  });

  it('teach the senior craft: system design, security, testing, writing, performance and accessibility', () => {
    const craft = [
      'system-design',
      'web-security',
      'testing',
      'tech-writing',
      'web-performance',
    ];
    for (const id of craft) {
      const path = LEARNING_PATHS.find((p) => p.id === id)!;
      expect(path.stages.map((s) => s.level)).toEqual([
        'foundations',
        'working',
        'professional',
        'expert',
      ]);
      for (const stage of path.stages) expect(stage.checkpoint).toBeTruthy();
    }
  });

  it('give every step hours, a detail, an outcome and only https links', () => {
    for (const path of LEARNING_PATHS) {
      expect(path.stages.length).toBeGreaterThan(0);
      expect(path.capstone.length).toBeGreaterThan(0);
      for (const step of pathSteps(path)) {
        expect(step.hours).toBeGreaterThan(0);
        expect(step.detail.length).toBeGreaterThan(20);
        expect(step.outcome.length).toBeGreaterThan(0);
        for (const resource of step.resources)
          if (resource.url) expect(resource.url).toMatch(/^https:\/\//);
      }
    }
  });

  it('cover what Studies was asked for: AI coding, frameworks, infrastructure, leadership, 3D and finance', () => {
    expect(LEARNING_PATHS.map((p) => p.topic)).toEqual(
      expect.arrayContaining([
        'ai',
        'ai-internals',
        'frameworks',
        'infrastructure',
        'leadership',
        '3d',
        'finance',
      ]),
    );
    expect(LEARNING_PATHS.every((p) => p.level === 'beginner')).toBe(true);
  });

  it('finds a step and its path, and adds up the hours', () => {
    const step = pathStep('ai-coding.agents.mcp');
    expect(step?.title).toBe('Model Context Protocol');
    expect(pathOfStep('ai-coding.agents.mcp')?.id).toBe('ai-coding');
    expect(pathStep('nope')).toBeUndefined();
    const ai = LEARNING_PATHS[0];
    expect(pathHours(ai)).toBe(
      pathSteps(ai).reduce((sum, s) => sum + s.hours, 0),
    );
  });
});

describe('studies requests', () => {
  it('accepts a platform from the presets', () => {
    for (const preset of TRAINING_PLATFORM_PRESETS)
      expect(
        trainingPlatformRequestSchema.safeParse({
          name: preset.name,
          url: preset.url,
          plan: preset.plan,
          topics: [...preset.topics],
        }).success,
      ).toBe(true);
  });

  it('rejects a link that is not a web address', () => {
    expect(
      trainingPlatformRequestSchema.safeParse({
        name: 'X',
        url: 'javascript:alert(1)',
      }).success,
    ).toBe(false);
    expect(
      courseRequestSchema.safeParse({ title: 'X', url: 'ftp://x' }).success,
    ).toBe(false);
  });

  it('checks session minutes and the path', () => {
    expect(
      studySessionRequestSchema.safeParse({ date: '2026-11-10', minutes: 45 })
        .success,
    ).toBe(true);
    expect(
      studySessionRequestSchema.safeParse({ date: '2026-11-10', minutes: 2 })
        .success,
    ).toBe(false);
    expect(
      studySessionRequestSchema.safeParse({
        date: '2026-11-10',
        minutes: 30,
        pathId: 'Not a path!',
      }).success,
    ).toBe(false);
  });

  it('takes a certification with dates', () => {
    expect(
      certificationRequestSchema.safeParse({
        name: 'CKAD',
        status: 'booked',
        examOn: '2027-03-01',
      }).success,
    ).toBe(true);
  });
});

describe('studies settings', () => {
  it('registers the weekly goal and every reminder window', () => {
    for (const key of [
      STUDY_WEEKLY_GOAL_SETTING,
      STUDY_IDLE_DAYS_SETTING,
      studyReminderSettingKey('subscription'),
      studyReminderSettingKey('exam'),
      studyReminderSettingKey('certification'),
    ]) {
      expect(appSetting(key)?.usedBy).toContain('svc-studies');
      expect(isKnownSettingKey(key)).toBe(true);
    }
  });

  it('registers the study coach', () => {
    const tool = requireAiTool('studies.study-coach');
    expect(tool.module).toBe('studies');
    expect(tool.where.path).toBe('/studies');
  });
});

describe('proof of skill', () => {
  const path = {
    id: 'p',
    stages: [
      { id: 'a', title: 'A', goal: '', level: 'foundations', steps: [] },
      { id: 'b', title: 'B', goal: '', level: 'working', steps: [] },
      { id: 'c', title: 'C', goal: '', level: 'working', steps: [] },
      { id: 'd', title: 'D', goal: '', level: 'expert', steps: [] },
    ],
  } as const;
  const proof = (stageId: string, pathId = 'p') => ({ pathId, stageId });

  it('reaches a level when every checkpoint up to it is proven', () => {
    expect(pathLevels(path, []).reached).toBeNull();
    expect(pathLevels(path, []).nextStageId).toBe('a');
    expect(pathLevels(path, [proof('a'), proof('b')])).toMatchObject({
      reached: 'foundations',
      nextStageId: 'c',
    });
    expect(pathLevels(path, [proof('a'), proof('b'), proof('c')]).reached).toBe(
      'working',
    );
    // A proof of a higher stage does not skip the ones below.
    expect(pathLevels(path, [proof('d')]).reached).toBeNull();
    expect(pathLevels(path, [proof('a', 'other')]).reached).toBeNull();
  });

  it('takes a proof with an https link and a date', () => {
    const ok = checkpointProofRequestSchema.safeParse({
      pathId: 'ai-coding',
      stageId: 'agents',
      kind: 'project',
      title: 'My MCP server',
      url: 'https://github.com/me/mcp',
      doneOn: '2026-11-28',
    });
    expect(ok.success).toBe(true);
    expect(
      checkpointProofRequestSchema.safeParse({
        pathId: 'ai-coding',
        stageId: 'agents',
        kind: 'trophy',
        title: 'x',
        doneOn: 'yesterday',
      }).success,
    ).toBe(false);
  });
});
