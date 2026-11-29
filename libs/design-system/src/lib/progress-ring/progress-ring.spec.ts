import { ringOffset } from './progress-ring';

describe('ringOffset', () => {
  it('hides the whole ring at 0 and none of it at 100', () => {
    expect(ringOffset(0, 100)).toBe(100);
    expect(ringOffset(100, 100)).toBe(0);
    expect(ringOffset(25, 100)).toBe(75);
  });
  it('clamps values out of range', () => {
    expect(ringOffset(-10, 100)).toBe(100);
    expect(ringOffset(140, 100)).toBe(0);
  });
});
