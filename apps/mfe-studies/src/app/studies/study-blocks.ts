import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { StudiesOverviewDto, StudyPlanDto } from '@life-island/contracts';
import { UiButton, UiDialog, UiIcon } from '@life-island/design-system';
import { StudiesApi } from '../api/studies-api';
import { planBlocks, type BlockDraft } from './blocks';
import { dateText, duration, errorText, today } from './labels';

/**
 * Study blocks: put the coach's week in the Agenda, each day at an hour you
 * pick, and see the blocks coming up. They show in the Agenda and in your
 * calendar app through its private link.
 */
@Component({
  selector: 'studies-blocks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiButton, UiDialog, UiIcon],
  templateUrl: './study-blocks.html',
  styleUrl: './study-blocks.css',
})
export class StudyBlocks {
  private readonly api = inject(StudiesApi);

  readonly data = input.required<StudiesOverviewDto>();
  readonly plan = input<StudyPlanDto | null>(null);
  readonly changed = output<void>();
  readonly failed = output<string>();

  protected readonly dateText = dateText;
  protected readonly duration = duration;
  protected readonly open = signal(false);
  protected readonly drafts = signal<BlockDraft[]>([]);
  protected readonly busy = signal(false);

  protected start(): void {
    const plan = this.plan();
    if (!plan) return;
    this.drafts.set(planBlocks(plan.output.schedule, today()));
    this.open.set(true);
  }

  protected set(i: number, patch: Partial<BlockDraft>): void {
    this.drafts.update((all) =>
      all.map((d, k) => (k === i ? { ...d, ...patch } : d)),
    );
  }

  protected chosen(): BlockDraft[] {
    return this.drafts().filter((d) => d.on && d.date && d.time);
  }

  protected save(): void {
    const blocks = this.chosen();
    if (!blocks.length || this.busy()) return;
    this.busy.set(true);
    this.api
      .addBlocks({
        blocks: blocks.map((b) => ({
          date: b.date,
          time: b.time,
          minutes: b.minutes,
          title: b.title,
        })),
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.open.set(false);
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.failed.emit(errorText(error, 'Could not add the blocks.'));
        },
      });
  }

  protected remove(id: string): void {
    this.api.removeBlock(id).subscribe({
      next: () => this.changed.emit(),
      error: (error: unknown) =>
        this.failed.emit(errorText(error, 'Could not remove the block.')),
    });
  }
}
