import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { UiProgressRing } from '@life-island/design-system';
import {
  FOCUS_PATH,
  FOCUS_PHASE_COLORS,
  FOCUS_QUERY,
  clockText,
} from './focus-clock';
import { FocusTimer } from './focus-timer';

/**
 * The running focus session, in the top bar of every page: the phase in its
 * colour, a ring of the time gone by and the time left. It opens the session
 * in Studies. It reads the browser only, never the studies service.
 */
@Component({
  selector: 'li-focus-chip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, UiProgressRing],
  template: `
    @if (chip(); as c) {
      <a
        class="chip"
        [class.chip--done]="c.done"
        [class.chip--still]="c.still"
        [routerLink]="path"
        [queryParams]="query"
        [style.--phase]="c.color"
        [attr.aria-label]="c.aria"
        [title]="c.aria"
      >
        <ui-progress-ring
          [value]="c.share"
          [color]="c.color"
          [size]="26"
          [label]="c.label"
        >
          <span class="tomato" aria-hidden="true">🍅</span>
        </ui-progress-ring>
        @if (c.done) {
          <span class="text">Done · log it</span>
        } @else {
          <span class="text label">{{ c.label }}</span>
          <span class="time">{{ c.time }}</span>
          @if (c.still) {
            <span class="mark" aria-hidden="true">{{
              c.waiting ? '▶' : '⏸'
            }}</span>
          }
        }
      </a>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .chip {
      --ring-stroke: 12;
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-1) var(--space-3) var(--space-1) var(--space-1);
      border: 1px solid color-mix(in srgb, var(--phase) 45%, transparent);
      border-radius: var(--radius-full);
      background: color-mix(in srgb, var(--phase) 12%, var(--surface-card));
      color: var(--text-primary);
      font-size: var(--text-sm);
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
      animation: ui-rise-in var(--duration-slow) var(--ease-out) both;
      transition: background-color var(--duration-fast) var(--ease-out);
    }
    .chip:hover {
      background: color-mix(in srgb, var(--phase) 22%, var(--surface-card));
    }
    .chip:focus-visible {
      outline: 2px solid var(--focus-ring, var(--accent));
      outline-offset: 2px;
    }
    .tomato {
      font-size: var(--text-xs);
      line-height: 1;
    }
    .time {
      font-variant-numeric: tabular-nums;
    }
    .label,
    .chip--done .text {
      color: var(--text-secondary);
    }
    .chip--still .time {
      color: var(--text-muted);
    }
    .mark {
      color: var(--text-muted);
      font-size: var(--text-xs);
    }
    @media (width <= 30rem) {
      .label,
      .mark {
        display: none;
      }
      .chip--done .text {
        display: none;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .chip {
        animation: none;
      }
    }
  `,
})
export class LiFocusChip {
  private readonly timer = inject(FocusTimer);
  protected readonly path = FOCUS_PATH;
  protected readonly query = FOCUS_QUERY;

  protected readonly chip = computed(() => {
    const v = this.timer.view();
    if (!v) return null;
    const color = FOCUS_PHASE_COLORS[v.kind];
    const time = clockText(v.position.leftMs);
    const round = `round ${v.round} of ${v.run.plan.rounds}`;
    const state = v.done
      ? 'done: open it to log it'
      : v.waiting
        ? `${v.label.toLowerCase()}: tap to go on`
        : v.paused
          ? `paused, ${time} left`
          : `${time} left`;
    return {
      color,
      label: v.label,
      time,
      share: v.done ? 100 : v.waiting ? 100 : v.position.share * 100,
      done: v.done,
      waiting: v.waiting,
      still: v.paused || v.waiting,
      aria: v.done
        ? `Focus session ${state}`
        : `Focus session, ${v.label}, ${round}, ${state}`,
    };
  });
}
