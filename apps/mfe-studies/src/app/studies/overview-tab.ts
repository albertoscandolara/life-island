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
  learningPath,
  pathStep,
  STUDY_TOPIC_LABELS,
  STUDY_TOPICS,
  type StudiesOverviewDto,
  type StudyTopic,
} from '@life-island/contracts';
import {
  UiBadge,
  UiButton,
  UiCard,
  UiColumnChart,
  UiDialog,
  UiEmptyState,
  UiIcon,
  type UiChartSeries,
} from '@life-island/design-system';
import { StudiesApi } from '../api/studies-api';
import { CoachTab } from './coach-tab';
import { RecallBlock } from './recall-block';
import { BriefBlock } from './brief-block';
import type { StudiesTab } from './studies-page';
import {
  dateText,
  duration,
  errorText,
  hours,
  safeUrl,
  textOrNull,
  today,
  TOPIC_COLORS,
} from './labels';
import { FocusTimer } from '@life-island/records-ui';
import { sessionSubjects } from './subjects';
import { upNext, type UpNextItem } from './up-next';

interface SessionDraft {
  date: string;
  minutes: number;
  /** `step:<id>`, `course:<id>`, `topic:<topic>`. */
  what: string;
  note: string;
}

/**
 * Overview: what to study now (Up next: Study now opens the focus timer on
 * it), your week planned
 * by the coach, your weeks against the goal and the latest sessions.
 */
@Component({
  selector: 'studies-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CoachTab,
    RecallBlock,
    BriefBlock,
    UiBadge,
    UiButton,
    UiCard,
    UiColumnChart,
    UiDialog,
    UiEmptyState,
    UiIcon,
  ],
  templateUrl: './overview-tab.html',
  styleUrls: ['./blocks.css', './overview-tab.css'],
})
export class OverviewTab {
  private readonly api = inject(StudiesApi);

  readonly data = input.required<StudiesOverviewDto>();
  readonly changed = output<void>();
  readonly failed = output<string>();
  readonly openPath = output<string>();
  readonly openTab = output<StudiesTab>();
  /** Study now: the Focus tab, with this step or course chosen. */
  readonly studyNow = output<string>();

  protected readonly topics = STUDY_TOPICS;
  protected readonly topicLabels = STUDY_TOPIC_LABELS;
  protected readonly topicColors = TOPIC_COLORS;
  protected readonly quick = [25, 50, 90];
  protected readonly duration = duration;
  protected readonly hours = hours;
  protected readonly dateText = dateText;
  protected readonly safeUrl = safeUrl;
  protected readonly busy = signal(false);
  protected readonly logOpen = signal(false);
  protected readonly draft = signal<SessionDraft>(this.emptyDraft());

  /** The focus session running now, on any page. */
  private readonly focus = inject(FocusTimer).run;
  /** The Up next card the running session is about. */
  protected readonly runningKey = computed(() => {
    const run = this.focus();
    if (!run || run.endedAt !== null) return null;
    return run.courseId
      ? `course:${run.courseId}`
      : run.stepId
        ? `step:${run.stepId}`
        : null;
  });

  protected readonly items = computed(() => upNext(this.data()));

  // ---- the chart --------------------------------------------------------

  protected readonly chart = computed(() => {
    const weeks = this.data().stats.weeks;
    const used = STUDY_TOPICS.filter((t) =>
      weeks.some((w) => (w.byTopic[t] ?? 0) > 0),
    );
    const series: UiChartSeries[] = used.map((t) => ({
      id: t,
      label: STUDY_TOPIC_LABELS[t],
      color: TOPIC_COLORS[t],
      values: weeks.map((w) => {
        const minutes = w.byTopic[t] ?? 0;
        return minutes ? Math.round((minutes / 60) * 10) / 10 : null;
      }),
    }));
    const goal = this.data().stats.weeklyGoalHours;
    return {
      buckets: weeks.map((w) => w.weekStart),
      series,
      goal: goal
        ? {
            id: 'goal',
            label: `Goal, ${goal} h`,
            color: 'var(--text-secondary)',
            values: weeks.map(() => goal),
          }
        : null,
    };
  });
  protected readonly hoursAxis = (v: number) =>
    `${v.toLocaleString('it-IT')} h`;
  protected readonly weekLabel = (key: string) => `Week of ${dateText(key)}`;
  protected readonly weekShort = (key: string) =>
    dateText(key).replace(/ \d{4}$/, '');

  protected readonly recent = computed(() => this.data().sessions.slice(0, 6));

  // ---- Study now ----------------------------------------------------------

  /** The value the Focus tab reads: `step:<id>` or `course:<id>`. */
  protected subjectOf(item: UpNextItem): string {
    return item.courseId ? `course:${item.courseId}` : `step:${item.stepId}`;
  }

  /** Logs a session you did not time, on the step or course of a card. */
  protected logQuick(item: UpNextItem, minutes: number): void {
    this.save({
      date: today(),
      minutes,
      stepId: item.courseId ? null : item.stepId,
      courseId: item.courseId,
      note: null,
    });
  }

  // ---- logging by hand ----------------------------------------------------

  /** What a session can be about: the open steps of the paths you follow, your courses, a topic. */
  protected readonly options = computed(() => sessionSubjects(this.data()));

  private emptyDraft(): SessionDraft {
    return { date: today(), minutes: 50, what: '', note: '' };
  }

  protected set(patch: Partial<SessionDraft>): void {
    this.draft.update((d) => ({ ...d, ...patch }));
  }

  protected log(): void {
    const d = this.draft();
    const [kind, value] = d.what.split(':') as [string, string];
    this.save(
      {
        date: d.date,
        minutes: d.minutes,
        stepId: kind === 'step' ? value : null,
        courseId: kind === 'course' ? value : null,
        topic: kind === 'topic' ? (value as StudyTopic) : undefined,
        note: textOrNull(d.note),
      },
      () => {
        this.draft.set({ ...this.emptyDraft(), what: d.what });
        this.logOpen.set(false);
      },
    );
  }

  private save(
    request: Parameters<StudiesApi['addSession']>[0],
    after?: () => void,
  ): void {
    this.busy.set(true);
    this.api.addSession(request).subscribe({
      next: () => {
        this.busy.set(false);
        after?.();
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.failed.emit(errorText(error, 'Could not log the session.'));
      },
    });
  }

  protected sessionLabel(s: StudiesOverviewDto['sessions'][number]): string {
    const data = this.data();
    if (s.stepId) return pathStep(s.stepId, data.catalogue)?.title ?? s.stepId;
    if (s.courseId)
      return data.courses.find((c) => c.id === s.courseId)?.title ?? 'A course';
    if (s.pathId)
      return learningPath(s.pathId, data.catalogue)?.name ?? s.pathId;
    return STUDY_TOPIC_LABELS[s.topic];
  }

  protected remove(id: string): void {
    this.api.removeSession(id).subscribe({
      next: () => this.changed.emit(),
      error: (error: unknown) =>
        this.failed.emit(errorText(error, 'Could not remove the session.')),
    });
  }
}
