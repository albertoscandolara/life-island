import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  conceptLayout,
  edgeOfBox,
  labelWidth,
  mapHeight,
  type Placed,
} from './concept-layout';

export interface UiMapNode {
  id: string;
  label: string;
  /** A categorical token (`var(--viz-2)`): what group it belongs to. */
  color: string;
  /** Shown on hover and read by screen readers (a note, its step). */
  title?: string;
}

export interface UiMapLink {
  id: string;
  from: string;
  to: string;
  /** Read from → label → to: "Delegation" "is part of" "4D framework". */
  label: string;
}

export interface UiMapLegendItem {
  label: string;
  color: string;
}

const WIDTH = 960;
const BOX_H = 32;
const LABEL_MAX = 22;

const short = (text: string) =>
  text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX - 1)}…` : text;

/**
 * A concept map: concepts as labelled boxes, coloured by group, joined by
 * arrows that say how they relate. Picking a concept emits it and brings its
 * links forward; `highlight` brings a set forward (what a step added).
 * The area lists the same concepts and links as text below it.
 */
@Component({
  selector: 'ui-concept-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (legend().length > 1) {
      <ul class="legend" role="list">
        @for (item of legend(); track item.label) {
          <li>
            <span class="key" [style.background]="item.color"></span
            >{{ item.label }}
          </li>
        }
      </ul>
    }
    <div class="scroll">
      <svg
        class="map"
        [attr.viewBox]="'0 0 ' + width + ' ' + height()"
        role="group"
        [attr.aria-label]="label()"
      >
        <defs>
          <marker
            id="ui-concept-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0 0 10 5 0 10Z" class="arrow" />
          </marker>
        </defs>
        @for (l of drawnLinks(); track l.id) {
          <g class="link" [class.link--dim]="l.dim" [class.link--on]="l.on">
            <line
              [attr.x1]="l.x1"
              [attr.y1]="l.y1"
              [attr.x2]="l.x2"
              [attr.y2]="l.y2"
              marker-end="url(#ui-concept-arrow)"
            />
            <text class="link__label" [attr.x]="l.mx" [attr.y]="l.my">
              {{ l.label }}
            </text>
          </g>
        }
        @for (n of drawnNodes(); track n.id) {
          <g
            class="node"
            [class.node--dim]="n.dim"
            [class.node--on]="n.id === selected()"
            [attr.transform]="'translate(' + n.x + ' ' + n.y + ')'"
            role="button"
            tabindex="0"
            [attr.aria-pressed]="n.id === selected()"
            [attr.aria-label]="n.label + (n.title ? ': ' + n.title : '')"
            (click)="picked.emit(n.id)"
            (keydown.enter)="picked.emit(n.id)"
            (keydown.space)="$event.preventDefault(); picked.emit(n.id)"
          >
            <title>{{ n.label }}{{ n.title ? ' · ' + n.title : '' }}</title>
            <rect
              [attr.x]="-n.w / 2"
              [attr.y]="-boxH / 2"
              [attr.width]="n.w"
              [attr.height]="boxH"
              rx="8"
              [style.--node]="n.color"
            />
            <text class="node__label" dy="0.35em">{{ n.short }}</text>
          </g>
        }
      </svg>
    </div>
  `,
  styleUrl: './chart.css',
  styles: `
    .scroll {
      overflow-x: auto;
      border-radius: var(--radius-md);
      background: var(--surface-sunken);
    }
    .map {
      display: block;
      width: 100%;
      min-width: 40rem;
      height: auto;
      font-size: 13px;
    }
    .arrow {
      fill: var(--viz-axis);
    }
    .link line {
      stroke: var(--viz-axis);
      stroke-width: 1.25;
    }
    .link__label {
      fill: var(--text-muted);
      font-size: 11px;
      text-anchor: middle;
      paint-order: stroke;
      stroke: var(--surface-sunken);
      stroke-width: 4px;
      stroke-linejoin: round;
    }
    .link--on line {
      stroke: var(--text-secondary);
      stroke-width: 2;
    }
    .link--on .link__label {
      fill: var(--text-primary);
      font-weight: 600;
    }
    .link--dim {
      opacity: 0.2;
    }
    .node {
      cursor: pointer;
      outline: none;
      transition: opacity var(--duration-fast) var(--ease-out);
    }
    .node rect {
      fill: color-mix(in srgb, var(--node) 18%, var(--surface-card));
      stroke: var(--node);
      stroke-width: 1.5;
    }
    .node--on rect {
      stroke-width: 3;
    }
    .node:focus-visible rect {
      stroke: var(--accent);
      stroke-width: 3;
    }
    .node__label {
      fill: var(--text-primary);
      text-anchor: middle;
      font-weight: 500;
      pointer-events: none;
    }
    .node--dim {
      opacity: 0.3;
    }
    @media (prefers-reduced-motion: reduce) {
      .node {
        transition: none;
      }
    }
  `,
})
export class UiConceptMap {
  readonly nodes = input.required<UiMapNode[]>();
  readonly links = input<UiMapLink[]>([]);
  readonly legend = input<UiMapLegendItem[]>([]);
  readonly selected = input<string | null>(null);
  /** Concepts to bring forward (the rest fade); null shows them all. */
  readonly highlight = input<readonly string[] | null>(null);
  readonly label = input('Concept map');
  readonly picked = output<string>();

  protected readonly width = WIDTH;
  protected readonly boxH = BOX_H;
  protected readonly height = computed(() =>
    mapHeight(this.nodes().length, WIDTH),
  );

  private readonly boxes = computed(() =>
    this.nodes().map((n) => {
      const text = short(n.label);
      return { ...n, short: text, w: labelWidth(text), h: BOX_H };
    }),
  );

  private readonly placed = computed(() =>
    conceptLayout(this.boxes(), this.links(), {
      width: WIDTH,
      height: this.height(),
      // Room between boxes for the link labels.
      gap: 28,
    }),
  );

  /** The concepts in front: the highlight, or the picked one and its neighbours. */
  private readonly front = computed<Set<string> | null>(() => {
    const pick = this.selected();
    if (pick) {
      const near = new Set([pick]);
      for (const l of this.links()) {
        if (l.from === pick) near.add(l.to);
        if (l.to === pick) near.add(l.from);
      }
      return near;
    }
    const lit = this.highlight();
    return lit ? new Set(lit) : null;
  });

  protected readonly drawnNodes = computed(() => {
    const at = this.placed();
    const front = this.front();
    return this.boxes().flatMap((b) => {
      const p = at.get(b.id);
      return p ? [{ ...b, ...p, dim: !!front && !front.has(b.id) }] : [];
    });
  });

  protected readonly drawnLinks = computed(() => {
    const at = this.placed();
    const size = new Map(this.boxes().map((b) => [b.id, b]));
    const front = this.front();
    const pick = this.selected();
    return this.links().flatMap((l) => {
      const a = at.get(l.from);
      const b = at.get(l.to);
      const sa = size.get(l.from);
      const sb = size.get(l.to);
      if (!a || !b || !sa || !sb || l.from === l.to) return [];
      const start: Placed = edgeOfBox(a, b, sa);
      const end: Placed = edgeOfBox(b, a, sb);
      return [
        {
          id: l.id,
          label: l.label,
          x1: start.x,
          y1: start.y,
          x2: end.x,
          y2: end.y,
          mx: (start.x + end.x) / 2,
          my: (start.y + end.y) / 2 - 4,
          on: !!pick && (l.from === pick || l.to === pick),
          dim: !!front && !(front.has(l.from) && front.has(l.to)),
        },
      ];
    });
  });
}
