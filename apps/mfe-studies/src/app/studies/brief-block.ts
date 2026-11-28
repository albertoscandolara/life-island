import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  BRIEF_KIND_LABELS,
  learningPath,
  pathStep,
  weekOf,
  type StudiesOverviewDto,
  type StudyBriefItemDto,
} from '@life-island/contracts';
import {
  UiAiPanel,
  UiAiStatus,
  UiBadge,
  UiButton,
  UiIcon,
} from '@life-island/design-system';
import { AiTool } from '@life-island/settings-ui';
import { StudiesApi } from '../api/studies-api';
import { dateText, errorText, safeUrl, today } from './labels';

/**
 * This week in your topics: the weekly brief, what changed in the topics of
 * the paths you follow, each item with one thing to try and the step it
 * fits.
 */
@Component({
  selector: 'studies-brief',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AiTool, UiAiPanel, UiAiStatus, UiBadge, UiButton, UiIcon],
  templateUrl: './brief-block.html',
  styleUrls: ['./blocks.css', './brief-block.css'],
})
export class BriefBlock {
  private readonly api = inject(StudiesApi);

  readonly data = input.required<StudiesOverviewDto>();
  readonly changed = output<void>();
  readonly failed = output<string>();
  readonly openPath = output<string>();

  protected readonly kindLabels = BRIEF_KIND_LABELS;
  protected readonly dateText = dateText;
  protected readonly safeUrl = safeUrl;
  protected readonly busy = signal(false);

  protected readonly brief = computed(() => this.data().brief);
  protected readonly latest = computed(() => this.brief().latest);
  /** Whether the latest brief covers this week. */
  protected readonly current = computed(
    () => this.latest()?.weekOf === weekOf(today()),
  );
  protected readonly following = computed(() =>
    this.data().paths.some((p) => p.status === 'following'),
  );

  protected stepTitle(item: StudyBriefItemDto): string | null {
    return item.stepId
      ? (pathStep(item.stepId, this.data().catalogue)?.title ?? null)
      : null;
  }

  protected pathName(item: StudyBriefItemDto): string | null {
    return item.pathId
      ? (learningPath(item.pathId, this.data().catalogue)?.name ?? null)
      : null;
  }

  protected write(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.api.writeBrief().subscribe({
      next: () => {
        this.busy.set(false);
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.failed.emit(errorText(error, 'Could not write the brief.'));
      },
    });
  }
}
