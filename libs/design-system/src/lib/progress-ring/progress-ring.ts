import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

const R = 45;
const C = 2 * Math.PI * R;

/** The stroke offset that shows `value` (0 to 100) of a ring's length. */
export function ringOffset(value: number, length = C): number {
  const v = Math.min(100, Math.max(0, value));
  return length * (1 - v / 100);
}

/**
 * Determinate progress as a ring, with what it measures inside it (a time, a
 * share). `color` is a token (`var(--viz-focus)`); the accent by default.
 * Used where a bar has no room or a countdown reads better round.
 */
@Component({
  selector: 'ui-progress-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'progressbar',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    '[attr.aria-valuenow]': 'rounded()',
    '[attr.aria-label]': 'label()',
    '[style.--ring-size]': 'size() + "px"',
  },
  template: `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle class="track" cx="50" cy="50" [attr.r]="r" />
      <circle
        class="fill"
        cx="50"
        cy="50"
        [attr.r]="r"
        [style.stroke]="color()"
        [attr.stroke-dasharray]="length"
        [attr.stroke-dashoffset]="offset()"
      />
    </svg>
    <span class="inside"><ng-content /></span>
  `,
  styles: `
    :host {
      position: relative;
      display: inline-grid;
      place-items: center;
      width: var(--ring-size);
      height: var(--ring-size);
      flex: none;
    }
    svg {
      position: absolute;
      inset: 0;
      transform: rotate(-90deg);
    }
    circle {
      fill: none;
      stroke-width: var(--ring-stroke, 8);
    }
    .track {
      stroke: var(--surface-sunken);
    }
    .fill {
      stroke-linecap: round;
      transition: stroke-dashoffset var(--duration-normal) linear;
    }
    .inside {
      position: relative;
      display: grid;
      place-items: center;
      text-align: center;
    }
    @media (prefers-reduced-motion: reduce) {
      .fill {
        transition: none;
      }
    }
  `,
})
export class UiProgressRing {
  readonly value = input(0);
  readonly label = input('Progress');
  readonly color = input('var(--accent)');
  /** Pixels across. */
  readonly size = input(48);
  protected readonly r = R;
  protected readonly length = C;
  protected readonly rounded = computed(() =>
    Math.round(Math.min(100, Math.max(0, this.value()))),
  );
  protected readonly offset = computed(() => ringOffset(this.value()));
}
