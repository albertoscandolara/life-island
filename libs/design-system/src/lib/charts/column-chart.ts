import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  barPath,
  columnWindow,
  labelEvery,
  niceRange,
  niceScale,
  observeWidth,
} from './scale';

export interface UiChartSeries {
  id: string;
  label: string;
  /** A colour token, e.g. `var(--viz-gas)`. */
  color: string;
  values: (number | null)[];
}

interface Segment {
  path: string;
  color: string;
  series: number;
}

const LEFT = 64;
const RIGHT = 8;
const TOP = 20;
const BOTTOM = 28;
const GAP = 2;
const MAX_BAR = 24;
/** The narrowest band a scrolling chart gives a column (a phone fits ~10). */
const MIN_BAND = 28;
/** Room under a scrolling chart for its scrollbar. */
const SCROLLBAR = 14;
/** Columns from the left edge at which the next chunk of the past is drawn. */
const NEAR_EDGE = 4;

/**
 * Columns over time: stacked (the parts of a whole, e.g. utilities in a
 * month) or grouped (side by side, e.g. two homes). One y-axis from zero.
 * Hover or focus a column for every series' value; the legend sits above.
 *
 * With `visible`, a long series shows its newest columns and scrolls sideways
 * to the past: the y-axis stays put, and older columns are drawn a chunk at
 * a time as you scroll towards them.
 */
@Component({
  selector: 'ui-column-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (series().length > 1 || line()) {
      <ul class="legend" role="list">
        @for (s of series(); track s.id) {
          <li>
            <span class="key" [style.background]="s.color"></span>{{ s.label }}
          </li>
        }
        @if (line(); as l) {
          <li>
            <span class="key key--line" [style.background]="l.color"></span
            >{{ l.label }}
          </li>
        }
      </ul>
    }
    <div
      class="frame"
      [style.height.px]="height() + (view().scrolling ? scrollbar : 0)"
    >
      @if (view().scrolling) {
        <svg
          class="svg"
          aria-hidden="true"
          [attr.width]="left"
          [attr.height]="height()"
        >
          @for (tick of scale().ticks; track tick) {
            <text
              class="tick"
              [attr.x]="left - 8"
              [attr.y]="y(tick)"
              dy="0.32em"
              text-anchor="end"
            >
              {{ format()(tick) }}
            </text>
          }
        </svg>
      }
      <div
        #scroller
        class="scroller"
        [class.scroller--on]="view().scrolling"
        [style.left.px]="view().scrolling ? left : 0"
        [attr.tabindex]="view().scrolling ? 0 : null"
        [attr.role]="view().scrolling ? 'group' : null"
        [attr.aria-label]="
          view().scrolling ? ariaLabel() + ', scroll for earlier periods' : null
        "
        (scroll)="scrolled()"
      >
        <div
          #track
          class="track"
          [style.width.px]="trackWidth()"
          [style.height.px]="height()"
        >
          <svg
            class="svg"
            [attr.width]="trackWidth()"
            [attr.height]="height()"
            role="img"
            [attr.aria-label]="ariaLabel()"
          >
            @for (tick of scale().ticks; track tick) {
              <line
                class="grid"
                [class.grid--base]="tick === 0"
                [attr.x1]="x0()"
                [attr.x2]="trackWidth() - right"
                [attr.y1]="y(tick)"
                [attr.y2]="y(tick)"
              />
              @if (!view().scrolling) {
                <text
                  class="tick"
                  [attr.x]="left - 8"
                  [attr.y]="y(tick)"
                  dy="0.32em"
                  text-anchor="end"
                >
                  {{ format()(tick) }}
                </text>
              }
            }
            @for (column of columns(); track column.key; let i = $index) {
              <g
                class="column"
                [class.column--dim]="hovered() !== null && hovered() !== i"
                [style.--i]="i"
              >
                @for (segment of column.segments; track $index) {
                  <path
                    class="bar"
                    [attr.d]="segment.path"
                    [attr.fill]="segment.color"
                  />
                }
              </g>
              @if (labelled(i)) {
                <text
                  class="tick tick--x"
                  [attr.x]="column.center"
                  [attr.y]="height() - 8"
                  text-anchor="middle"
                >
                  {{ shortLabel()(column.key) }}
                </text>
              }
            }
            @if (linePath(); as path) {
              <path
                class="line draw"
                pathLength="1"
                [attr.d]="path.d"
                [attr.stroke]="path.color"
              />
              @for (p of path.points; track $index) {
                @if (p) {
                  <circle
                    class="dot"
                    [attr.cx]="p.x"
                    [attr.cy]="p.y"
                    [attr.r]="hovered() === $index ? 4.5 : 3"
                    [attr.fill]="path.color"
                  />
                }
              }
            }
            @for (label of directLabels(); track label.index) {
              <text
                class="value"
                [attr.x]="label.x"
                [attr.y]="label.y"
                text-anchor="middle"
              >
                {{ format()(label.value) }}
              </text>
            }
            @for (column of columns(); track column.key; let i = $index) {
              <rect
                class="hit"
                [attr.x]="column.hitX"
                [attr.y]="top"
                [attr.width]="column.hitWidth"
                [attr.height]="plotHeight()"
                tabindex="0"
                [class.hit--pick]="pickable()"
                [attr.role]="pickable() ? 'button' : null"
                [attr.aria-label]="describe(i)"
                (pointerenter)="hovered.set(i)"
                (pointerleave)="hovered.set(null)"
                (focus)="hovered.set(i)"
                (blur)="hovered.set(null)"
                (click)="open(i)"
                (keydown.enter)="open(i)"
              />
            }
          </svg>
          @if (tooltip(); as tip) {
            <div
              class="tooltip"
              [style.left.px]="tip.x"
              [style.top.px]="top"
              [class.tooltip--left]="tip.flip"
            >
              <div class="tooltip__title">{{ label()(tip.key) }}</div>
              @if (mode() === 'stacked' && series().length > 1) {
                <div class="tooltip__row tooltip__row--total">
                  <strong>{{ format()(tip.total) }}</strong
                  ><span>Total</span>
                </div>
              }
              @for (row of tip.rows; track row.label) {
                <div class="tooltip__row">
                  <span class="line" [style.background]="row.color"></span>
                  <strong>{{
                    row.value === null ? '–' : format()(row.value)
                  }}</strong>
                  <span>{{ row.label }}</span>
                </div>
              }
              @if (pickable() && pickHint()) {
                <div class="tooltip__hint">{{ pickHint() }}</div>
              }
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styleUrl: './chart.css',
})
export class UiColumnChart {
  readonly buckets = input.required<string[]>();
  readonly series = input.required<UiChartSeries[]>();
  readonly mode = input<'stacked' | 'grouped'>('stacked');
  readonly height = input(260);
  readonly format = input<(value: number) => string>((v) => String(v));
  readonly label = input<(key: string) => string>((k) => k);
  readonly shortLabel = input<(key: string) => string>((k) => k);
  readonly ariaLabel = input('Chart');
  /** Shares one scale between small multiples, so their heights compare. */
  readonly maxValue = input<number | null>(null);
  /**
   * One line over the columns on the same axis (what was kept of what came
   * in); it may go below zero, and the axis follows it there.
   */
  readonly line = input<UiChartSeries | null>(null);
  /** A column opens what is behind it (a click or Enter emits its bucket). */
  readonly pickable = input(false);
  /** Said in the tooltip of a pickable column, e.g. "Click to see the movements". */
  readonly pickHint = input('');
  readonly pick = output<string>();
  /**
   * How many columns fit the width at most (e.g. 24 months): a longer series
   * scrolls sideways, newest at the right, and draws the past as you get to
   * it. Without it every column shares the width.
   */
  readonly visible = input<number | null>(null);

  protected readonly left = LEFT;
  protected readonly right = RIGHT;
  protected readonly top = TOP;
  protected readonly scrollbar = SCROLLBAR;
  protected readonly width = signal(600);
  protected readonly hovered = signal<number | null>(null);
  /** Chunks of the past drawn beyond the first width; back to one on new data. */
  private readonly chunks = linkedSignal({
    source: this.buckets,
    computation: () => 1,
  });
  private readonly scrollLeft = signal(0);
  private readonly scroller =
    viewChild.required<ElementRef<HTMLElement>>('scroller');
  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
  /** Whether the view keeps to the newest column (until you scroll back). */
  private pinned = true;
  /** The scroll width before a chunk of the past was drawn, to keep the view still. */
  private shiftFrom: number | null = null;
  /** Where the chart itself last scrolled to: that scroll is not yours. */
  private placedAt: number | null = null;

  protected readonly plotHeight = computed(() => this.height() - TOP - BOTTOM);
  private readonly plotWidth = computed(() =>
    Math.max(1, this.width() - LEFT - RIGHT),
  );
  protected readonly view = computed(() =>
    columnWindow(
      this.buckets().length,
      this.plotWidth(),
      this.visible(),
      this.chunks(),
      MIN_BAND,
    ),
  );
  private readonly band = computed(() => this.view().band);
  /** Where the first column starts: past the y-axis, unless it scrolls. */
  protected readonly x0 = computed(() => (this.view().scrolling ? 0 : LEFT));
  protected readonly trackWidth = computed(() =>
    this.view().scrolling
      ? this.band() * (this.buckets().length - this.view().start) + RIGHT
      : this.width(),
  );

  /** The buckets and values drawn now: all of them, or the newest when it scrolls. */
  private readonly drawnBuckets = computed(() =>
    this.buckets().slice(this.view().start),
  );
  private readonly drawnSeries = computed(() => {
    const start = this.view().start;
    return start
      ? this.series().map((s) => ({ ...s, values: s.values.slice(start) }))
      : this.series();
  });
  private readonly drawnLine = computed(() => {
    const line = this.line();
    const start = this.view().start;
    return line && start ? { ...line, values: line.values.slice(start) } : line;
  });

  private readonly totals = computed(() =>
    this.drawnBuckets().map((_, i) =>
      this.drawnSeries().reduce((sum, s) => sum + (s.values[i] ?? 0), 0),
    ),
  );

  /** On every column, drawn or not, so the axis holds still as the past comes in. */
  protected readonly scale = computed(() => {
    const max =
      this.mode() === 'stacked'
        ? Math.max(
            0,
            ...this.buckets().map((_, i) =>
              this.series().reduce((sum, s) => sum + (s.values[i] ?? 0), 0),
            ),
          )
        : Math.max(
            0,
            ...this.series().flatMap((s) => s.values.map((v) => v ?? 0)),
          );
    const top = Math.max(max, this.maxValue() ?? 0);
    const line = (this.line()?.values ?? []).filter(
      (v): v is number => v !== null,
    );
    const low = Math.min(0, ...line);
    if (low < 0) return niceRange(low, Math.max(top, ...line));
    return { min: 0, ...niceScale(Math.max(top, ...line)) };
  });

  private readonly allSeries = computed(() => {
    const line = this.drawnLine();
    return line ? [...this.drawnSeries(), line] : this.drawnSeries();
  });

  /** The line's path and points, a gap where a value is missing. */
  protected readonly linePath = computed(() => {
    const line = this.drawnLine();
    if (!line) return null;
    const columns = this.columns();
    const points = line.values.map((v, i) =>
      v === null || !columns[i] ? null : { x: columns[i].center, y: this.y(v) },
    );
    let d = '';
    let pen = false;
    for (const p of points) {
      if (!p) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${p.x},${p.y} `;
      pen = true;
    }
    return d ? { d: d.trim(), points, color: line.color } : null;
  });

  protected readonly every = computed(() =>
    labelEvery(this.view().perView, this.plotWidth(), 56),
  );

  protected readonly columns = computed(() => {
    const band = this.band();
    const x0 = this.x0();
    const series = this.drawnSeries();
    return this.drawnBuckets().map((key, i) => {
      const center = x0 + band * (i + 0.5);
      const segments: Segment[] = [];
      if (this.mode() === 'stacked') {
        const width = Math.min(MAX_BAR, band * 0.64);
        let base = 0;
        series.forEach((s, si) => {
          const value = s.values[i] ?? 0;
          if (value <= 0) return;
          const y0 = this.y(base);
          const y1 = this.y(base + value);
          base += value;
          // The surface gap: each segment gives up 2px at its base.
          const isBottom = segments.length === 0;
          const height = y0 - y1 - (isBottom ? 0 : GAP);
          const isTop = series
            .slice(si + 1)
            .every((other) => !(other.values[i] ?? 0));
          segments.push({
            path: isTop
              ? barPath(center - width / 2, y1, width, height)
              : rectPath(center - width / 2, y1, width, height),
            color: s.color,
            series: si,
          });
        });
      } else {
        const count = series.length;
        const group = Math.min(band * 0.8, MAX_BAR * count + GAP * (count - 1));
        const width = Math.max(2, (group - GAP * (count - 1)) / count);
        series.forEach((s, si) => {
          const value = s.values[i] ?? 0;
          if (value <= 0) return;
          const x = center - group / 2 + si * (width + GAP);
          segments.push({
            path: barPath(x, this.y(value), width, this.y(0) - this.y(value)),
            color: s.color,
            series: si,
          });
        });
      }
      return {
        key,
        center,
        segments,
        hitX: x0 + band * i,
        hitWidth: band,
      };
    });
  });

  /** The tallest column and the last one carry their value; the rest live in the tooltip and table. */
  protected readonly directLabels = computed(() => {
    if (this.mode() !== 'stacked') return [];
    const totals = this.totals();
    if (!totals.length) return [];
    const max = totals.indexOf(Math.max(...totals));
    const last = totals.length - 1;
    return [...new Set([max, last])]
      .filter((index) => totals[index] > 0)
      .map((index) => ({
        index,
        value: totals[index],
        x: this.columns()[index].center,
        y: this.y(totals[index]) - 6,
      }));
  });

  protected readonly tooltip = computed(() => {
    const i = this.hovered();
    if (i === null) return null;
    const column = this.columns()[i];
    if (!column) return null;
    const shown =
      column.center - (this.view().scrolling ? this.scrollLeft() : 0);
    return {
      key: column.key,
      x: column.center,
      flip: shown > this.plotWidth() * 0.6,
      total: this.totals()[i],
      rows: this.allSeries().map((s) => ({
        label: s.label,
        color: s.color,
        value: s.values[i],
      })),
    };
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const stop = observeWidth(host, (width) =>
        this.width.set(Math.max(240, width)),
      );
      destroyRef.onDestroy(stop);
    });
    // Once the strip is laid out at its new size (before it is painted):
    // keep the newest column in view, and the view still when the past is drawn.
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.place());
      observer.observe(this.track().nativeElement);
      observer.observe(this.scroller().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  private place(): void {
    if (!this.view().scrolling) return;
    const el = this.scroller().nativeElement;
    if (this.shiftFrom !== null) {
      el.scrollLeft += el.scrollWidth - this.shiftFrom;
      this.shiftFrom = null;
    } else if (this.pinned) {
      el.scrollLeft = el.scrollWidth;
    }
    this.placedAt = el.scrollLeft;
    this.scrollLeft.set(el.scrollLeft);
  }

  /** Whether a column carries its x label: never two that overlap, always the newest. */
  protected labelled(i: number): boolean {
    const count = this.columns().length;
    if (!this.view().scrolling)
      return i % this.every() === 0 || i === count - 1;
    // Counted from the newest, so the labels stay put as the past comes in.
    return (count - 1 - i) % this.every() === 0;
  }

  protected scrolled(): void {
    if (!this.view().scrolling) return;
    const el = this.scroller().nativeElement;
    this.scrollLeft.set(el.scrollLeft);
    // The chart's own scroll (to the newest column, or to keep the view
    // still) arrives late, maybe after a resize: only yours unpins the view.
    if (this.placedAt === null || Math.abs(el.scrollLeft - this.placedAt) > 1)
      this.pinned = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    this.placedAt = null;
    if (
      this.shiftFrom === null &&
      this.view().start > 0 &&
      el.scrollLeft < this.band() * NEAR_EDGE
    ) {
      this.shiftFrom = el.scrollWidth;
      this.chunks.update((n) => n + 1);
    }
  }

  protected y(value: number): number {
    const { min, max } = this.scale();
    return TOP + this.plotHeight() * (1 - (value - min) / (max - min || 1));
  }

  protected open(i: number): void {
    const key = this.drawnBuckets()[i];
    if (this.pickable() && key !== undefined) this.pick.emit(key);
  }

  protected describe(i: number): string {
    const parts = this.allSeries()
      .map((s) => `${s.label} ${this.format()(s.values[i] ?? 0)}`)
      .join(', ');
    return `${this.label()(this.drawnBuckets()[i])}: ${parts}`;
  }
}

function rectPath(x: number, y: number, width: number, height: number): string {
  if (height <= 0) return '';
  return `M${x},${y} H${x + width} V${y + height} H${x} Z`;
}
