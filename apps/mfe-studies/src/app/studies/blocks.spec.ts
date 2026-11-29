import { nextDateFor, planBlocks } from './blocks';

describe('study blocks', () => {
  it('puts a plan day on its next date, today included', () => {
    // 2026-11-28 is a Saturday.
    expect(nextDateFor('Saturday', '2026-11-28')).toBe('2026-11-28');
    expect(nextDateFor('Monday', '2026-11-28')).toBe('2026-11-30');
    expect(nextDateFor('martedì', '2026-11-28')).toBe('2026-12-01');
    expect(nextDateFor('Friday evening', '2026-11-28')).toBe('2026-12-04');
    expect(nextDateFor('Someday', '2026-11-28')).toBeNull();
  });

  it('turns the week into blocks at an hour, rounded to five minutes', () => {
    const [a, b] = planBlocks(
      [
        { day: 'Monday', minutes: 47, what: 'MCP server, first tool' },
        { day: 'Whenever', minutes: 5, what: '' },
      ],
      '2026-11-28',
      '19:30',
    );
    expect(a).toEqual({
      on: true,
      date: '2026-11-30',
      time: '19:30',
      minutes: 45,
      title: 'MCP server, first tool',
    });
    expect(b).toMatchObject({ on: false, minutes: 15, title: 'Study' });
  });
});
