import type { DeadlineDto } from '@life-island/contracts';
import { buildEntries, openEntries } from './timeline.js';

const deadline = (over: Partial<DeadlineDto>): DeadlineDto => ({
  id: 'bill:1:2026-10-01',
  module: 'home',
  kind: 'bill',
  title: 'Electricity bill due',
  detail: null,
  date: '2026-10-01',
  amount: 80,
  path: '/home',
  ...over,
});

describe('auto-paid deadlines', () => {
  const entries = buildEntries({
    today: '2026-11-16',
    window: { from: '2026-09-01', to: '2026-12-31' },
    deadlines: [
      deadline({ id: 'paid', autoPaid: true }),
      deadline({ id: 'to-pay' }),
      deadline({ id: 'soon', date: '2026-11-20', autoPaid: true }),
    ],
    items: [],
    calendar: false,
    handled: new Set(),
  });

  it('are handled on their own, never late or coming up', () => {
    const byId = new Map(entries.map((e) => [e.key.split(':')[2], e]));
    expect(byId.get('paid')).toMatchObject({ handled: true, autoPaid: true });
    expect(byId.get('to-pay')).toMatchObject({
      handled: false,
      autoPaid: false,
    });
    expect(openEntries(entries, 30).map((e) => e.key)).toEqual([
      'module:home:to-pay',
    ]);
  });
});

describe('dates a document closes', () => {
  it('carry the document that proves them, for the Upload proof button', () => {
    const [insurance, bill] = buildEntries({
      today: '2026-11-16',
      window: { from: '2026-09-01', to: '2026-12-31' },
      deadlines: [
        deadline({
          id: 'ins',
          module: 'cars',
          date: '2026-11-20',
          proof: 'the new insurance certificate',
        }),
        deadline({ id: 'bill', date: '2026-11-21' }),
      ],
      items: [],
      calendar: false,
      handled: new Set(),
    });
    expect(insurance).toMatchObject({
      key: 'module:cars:ins',
      proof: 'the new insurance certificate',
      handled: false,
    });
    expect(bill.proof).toBeNull();
  });
});

describe('area dates with a time', () => {
  it('keep a valid time of day (a study block) and drop anything else', () => {
    const [block, odd] = buildEntries({
      today: '2026-11-16',
      window: { from: '2026-09-01', to: '2026-12-31' },
      deadlines: [
        deadline({
          id: 'block:1',
          module: 'studies',
          kind: 'study-block',
          date: '2026-11-20',
          time: '19:30',
        }),
        deadline({ id: 'odd', date: '2026-11-21', time: '25:99' }),
      ],
      items: [],
      calendar: false,
      handled: new Set(),
    });
    expect(block).toMatchObject({ kind: 'study-block', time: '19:30' });
    expect(odd.time).toBeNull();
  });
});
