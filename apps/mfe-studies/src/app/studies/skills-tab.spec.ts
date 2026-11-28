import {
  LEARNING_PATHS,
  type StudiesOverviewDto,
} from '@life-island/contracts';
import { levelRows } from './skills-tab';

const proof = (pathId: string, stageId: string) => ({
  id: `${pathId}/${stageId}`,
  pathId,
  stageId,
  kind: 'project',
  title: 'Proof',
  url: null,
  note: null,
  doneOn: '2026-11-01',
  createdAt: '2026-11-01T00:00:00Z',
});

describe('levelRows', () => {
  it('puts each path you follow on its levels, with the next checkpoint', () => {
    const rows = levelRows({
      catalogue: [...LEARNING_PATHS],
      paths: [
        { pathId: 'ai-coding', status: 'following' },
        { pathId: 'angular', status: null },
      ],
      proofs: [proof('ai-coding', 'foundations'), proof('3d', 'x')],
    } as unknown as StudiesOverviewDto);
    expect(rows.map((r) => r.path.id)).toEqual(['ai-coding', '3d']);
    const ai = rows[0];
    expect(ai.reached).toBe('foundations');
    expect(ai.ladder.map((l) => [l.level, l.reached])).toEqual([
      ['foundations', true],
      ['working', false],
      ['professional', false],
      ['expert', false],
    ]);
    expect(ai.ladder[1]).toMatchObject({ proven: 0, of: 2 });
    expect(ai.next?.id).toBe('daily');
    expect(ai.proofs).toBe(1);
  });
});
