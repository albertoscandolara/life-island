/*
 * Where each concept of a concept map sits: a force layout (linked concepts
 * pull together, all of them push apart), started from the same spiral every
 * time so a map you reopen looks the same, then fitted to the frame with no
 * two labels on top of each other.
 */

export interface LayoutNode {
  id: string;
  /** Width and height of its label box. */
  w: number;
  h: number;
}

export interface LayoutEdge {
  from: string;
  to: string;
}

export interface Placed {
  x: number;
  y: number;
}

export interface LayoutOptions {
  width: number;
  height: number;
  /** Space kept between two boxes and around the frame. */
  gap?: number;
  iterations?: number;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** The frame a map of `count` concepts needs, at a fixed width. */
export function mapHeight(count: number, width: number): number {
  const rows = Math.ceil(Math.sqrt(Math.max(count, 1)) * 1.1);
  return Math.max(Math.round(width * 0.45), rows * 72 + 48);
}

/** Positions (box centres) for every node, inside the frame. */
export function conceptLayout(
  nodes: readonly LayoutNode[],
  edges: readonly LayoutEdge[],
  options: LayoutOptions,
): Map<string, Placed> {
  const { width, height } = options;
  const gap = options.gap ?? 12;
  const iterations = options.iterations ?? 300;
  const result = new Map<string, Placed>();
  if (!nodes.length) return result;
  if (nodes.length === 1) {
    result.set(nodes[0].id, { x: width / 2, y: height / 2 });
    return result;
  }

  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const pos = nodes.map((_, i) => {
    // A sunflower spiral: the first concepts in the middle, later ones around.
    const r = Math.sqrt(i + 0.5) / Math.sqrt(nodes.length);
    return {
      x: Math.cos(i * GOLDEN_ANGLE) * r,
      y: Math.sin(i * GOLDEN_ANGLE) * r,
    };
  });
  const pairs = edges.flatMap((e) => {
    const a = index.get(e.from);
    const b = index.get(e.to);
    return a === undefined || b === undefined || a === b ? [] : [[a, b]];
  });

  // Fruchterman–Reingold in a unit square, cooling as it goes.
  const k = Math.sqrt(1 / nodes.length);
  let temperature = 0.1;
  const cool = temperature / (iterations + 1);
  for (let step = 0; step < iterations; step++) {
    const move = pos.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < pos.length; i++)
      for (let j = i + 1; j < pos.length; j++) {
        let dx = pos[i].x - pos[j].x;
        let dy = pos[i].y - pos[j].y;
        let d = Math.hypot(dx, dy);
        if (d < 1e-6) {
          // Two on the same spot: part them the same way every time.
          dx = 1e-3 * (i - j);
          dy = 1e-3;
          d = Math.hypot(dx, dy);
        }
        const push = (k * k) / d;
        move[i].x += (dx / d) * push;
        move[i].y += (dy / d) * push;
        move[j].x -= (dx / d) * push;
        move[j].y -= (dy / d) * push;
      }
    for (const [a, b] of pairs) {
      const dx = pos[a].x - pos[b].x;
      const dy = pos[a].y - pos[b].y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const pull = (d * d) / k;
      move[a].x -= (dx / d) * pull;
      move[a].y -= (dy / d) * pull;
      move[b].x += (dx / d) * pull;
      move[b].y += (dy / d) * pull;
    }
    for (let i = 0; i < pos.length; i++) {
      // A little gravity keeps unlinked concepts from drifting off.
      move[i].x -= pos[i].x * k * 0.5;
      move[i].y -= pos[i].y * k * 0.5;
      const d = Math.hypot(move[i].x, move[i].y) || 1e-6;
      const limited = Math.min(d, temperature);
      pos[i].x += (move[i].x / d) * limited;
      pos[i].y += (move[i].y / d) * limited;
    }
    temperature -= cool;
  }

  // Fit to the frame, keeping every box inside it.
  const xs = pos.map((p) => p.x);
  const ys = pos.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX || 1;
  const spanY = Math.max(...ys) - minY || 1;
  const placed = nodes.map((n, i) => {
    const left = gap + n.w / 2;
    const top = gap + n.h / 2;
    return {
      x: left + ((pos[i].x - minX) / spanX) * (width - 2 * left),
      y: top + ((pos[i].y - minY) / spanY) * (height - 2 * top),
    };
  });
  separate(nodes, placed, { width, height, gap });
  nodes.forEach((n, i) => result.set(n.id, placed[i]));
  return result;
}

/** Pushes overlapping boxes apart, along the shorter way out. */
function separate(
  nodes: readonly LayoutNode[],
  placed: Placed[],
  frame: { width: number; height: number; gap: number },
): void {
  const { width, height, gap } = frame;
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const overlapX =
          (nodes[i].w + nodes[j].w) / 2 + gap - Math.abs(a.x - b.x);
        const overlapY =
          (nodes[i].h + nodes[j].h) / 2 + gap - Math.abs(a.y - b.y);
        if (overlapX <= 0 || overlapY <= 0) continue;
        moved = true;
        if (overlapX < overlapY) {
          const s = a.x < b.x || (a.x === b.x && i < j) ? -1 : 1;
          a.x += (s * overlapX) / 2;
          b.x -= (s * overlapX) / 2;
        } else {
          const s = a.y < b.y || (a.y === b.y && i < j) ? -1 : 1;
          a.y += (s * overlapY) / 2;
          b.y -= (s * overlapY) / 2;
        }
      }
    for (let i = 0; i < nodes.length; i++) {
      const hw = nodes[i].w / 2 + gap / 2;
      const hh = nodes[i].h / 2 + gap / 2;
      placed[i].x = Math.min(Math.max(placed[i].x, hw), width - hw);
      placed[i].y = Math.min(Math.max(placed[i].y, hh), height - hh);
    }
    if (!moved) return;
  }
}

/**
 * Where a line from a box's centre towards `to` leaves the box, so a link's
 * arrow ends at the edge of the concept, not under its label.
 */
export function edgeOfBox(
  from: Placed,
  to: Placed,
  box: { w: number; h: number },
): Placed {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (!dx && !dy) return { ...from };
  const sx = dx ? box.w / 2 / Math.abs(dx) : Infinity;
  const sy = dy ? box.h / 2 / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy, 1);
  return { x: from.x + dx * s, y: from.y + dy * s };
}

/** The width of a label box, from its text (the map's font, roughly). */
export function labelWidth(text: string, max = 168): number {
  return Math.min(max, Math.round(text.length * 7.2 + 24));
}
