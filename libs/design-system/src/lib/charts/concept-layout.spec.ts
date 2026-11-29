import {
  conceptLayout,
  edgeOfBox,
  labelWidth,
  mapHeight,
  type LayoutNode,
} from './concept-layout';

const box = (id: string): LayoutNode => ({ id, w: 100, h: 32 });
const at = (placed: Map<string, { x: number; y: number }>, id: string) => {
  const p = placed.get(id);
  if (!p) throw new Error(`${id} was not placed`);
  return p;
};
const frame = { width: 800, height: 480 };

const overlaps = (
  nodes: LayoutNode[],
  placed: Map<string, { x: number; y: number }>,
) => {
  let count = 0;
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const a = at(placed, nodes[i].id);
      const b = at(placed, nodes[j].id);
      if (
        Math.abs(a.x - b.x) < (nodes[i].w + nodes[j].w) / 2 &&
        Math.abs(a.y - b.y) < (nodes[i].h + nodes[j].h) / 2
      )
        count++;
    }
  return count;
};

describe('concept map layout', () => {
  it('puts a lone concept in the middle', () => {
    expect(conceptLayout([box('a')], [], frame).get('a')).toEqual({
      x: 400,
      y: 240,
    });
    expect(conceptLayout([], [], frame).size).toBe(0);
  });

  it('keeps every box inside the frame, none on top of another', () => {
    const nodes = Array.from({ length: 24 }, (_, i) => box(`n${i}`));
    const edges = nodes.slice(1).map((n, i) => ({
      from: n.id,
      to: nodes[Math.floor(i / 3)].id,
    }));
    const height = mapHeight(nodes.length, frame.width);
    const placed = conceptLayout(nodes, edges, { width: 800, height });
    for (const n of nodes) {
      const p = at(placed, n.id);
      expect(p.x - n.w / 2).toBeGreaterThanOrEqual(0);
      expect(p.x + n.w / 2).toBeLessThanOrEqual(800);
      expect(p.y - n.h / 2).toBeGreaterThanOrEqual(0);
      expect(p.y + n.h / 2).toBeLessThanOrEqual(height);
    }
    expect(overlaps(nodes, placed)).toBe(0);
  });

  it('draws linked concepts closer than unlinked ones', () => {
    const nodes = ['a', 'b', 'c', 'd', 'e', 'f'].map(box);
    const edges = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'a', to: 'c' },
      { from: 'd', to: 'e' },
      { from: 'e', to: 'f' },
      { from: 'd', to: 'f' },
    ];
    const p = conceptLayout(nodes, edges, frame);
    const d = (x: string, y: string) =>
      Math.hypot(at(p, x).x - at(p, y).x, at(p, x).y - at(p, y).y);
    const within = (d('a', 'b') + d('b', 'c') + d('d', 'e')) / 3;
    const across = (d('a', 'd') + d('b', 'e') + d('c', 'f')) / 3;
    expect(within).toBeLessThan(across);
  });

  it('draws the same map the same way every time', () => {
    const nodes = ['a', 'b', 'c', 'd'].map(box);
    const edges = [{ from: 'a', to: 'b' }];
    expect([...conceptLayout(nodes, edges, frame)]).toEqual([
      ...conceptLayout(nodes, edges, frame),
    ]);
  });

  it('ends an arrow at the edge of the box', () => {
    const size = { w: 100, h: 40 };
    expect(edgeOfBox({ x: 0, y: 0 }, { x: 200, y: 0 }, size)).toEqual({
      x: 50,
      y: 0,
    });
    expect(edgeOfBox({ x: 0, y: 0 }, { x: 0, y: -100 }, size)).toEqual({
      x: 0,
      y: -20,
    });
    // Inside the box already: stays where the target is.
    expect(edgeOfBox({ x: 0, y: 0 }, { x: 10, y: 5 }, size)).toEqual({
      x: 10,
      y: 5,
    });
  });

  it('sizes labels and frames', () => {
    expect(labelWidth('Agency')).toBe(67);
    expect(labelWidth('A very long concept name that never ends')).toBe(168);
    expect(mapHeight(1, 800)).toBe(360);
    expect(mapHeight(100, 800)).toBeGreaterThan(mapHeight(10, 800));
  });
});
