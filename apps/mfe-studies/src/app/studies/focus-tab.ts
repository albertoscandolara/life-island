import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  FOCUS_DEFAULTS,
  FOCUS_PHASE_LABELS,
  FOCUS_RATINGS,
  FOCUS_RULES,
  focusTotalMinutes,
  STUDY_TOPIC_LABELS,
  STUDY_TOPICS,
  type FocusPresetDto,
  type StudiesOverviewDto,
} from '@life-island/contracts';
import {
  UiButton,
  UiCard,
  UiColumnChart,
  UiConfirmDialog,
  UiEmptyState,
  UiIcon,
  type UiChartSeries,
} from '@life-island/design-system';
import {
  FOCUS_PHASE_COLORS,
  FocusTimer,
  canExtend,
  clockText,
  focusLogMinutes,
} from '@life-island/records-ui';
import { StudiesApi } from '../api/studies-api';
import { FocusTomato } from './focus-tomato';
import {
  emptyPresetForm,
  focusInsights,
  hourLabel,
  planSummary,
  presetErrors,
  usedHours,
  type FocusInsight,
  type PresetForm,
} from './focus-view';
import { dateText, duration, errorText, hours, today } from './labels';
import { sessionSubjects, subjectOf } from './subjects';

/** Your last choices, for the next session (this browser only). */
const CHOICE_KEY = 'studies.focus-choice';

interface FocusChoice {
  presetId: string;
  subject: string;
  autoBreaks: boolean;
  autoFocus: boolean;
}

const DEFAULT_CHOICE: FocusChoice = {
  presetId: 'classic',
  subject: '',
  autoBreaks: true,
  autoFocus: false,
};

function readChoice(): FocusChoice {
  try {
    const raw = localStorage.getItem(CHOICE_KEY);
    return { ...DEFAULT_CHOICE, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return DEFAULT_CHOICE;
  }
}

function writeChoice(choice: FocusChoice): void {
  try {
    localStorage.setItem(CHOICE_KEY, JSON.stringify(choice));
  } catch {
    // Only the choice for next time is lost.
  }
}

/** The kitchen table the tomato timer stands on (tools/scene-models `kitchen_table.py`). */
const TABLE_URL = new URL('focus/kitchen-table.webp', import.meta.url).href;

/**
 * Focus: the Pomodoro timer of Studies. Pick what you study and a session
 * (Life Island's or one of yours), say what you mean to do, and go: the
 * voice counts you into each round and break, the chip in the top bar keeps
 * the time on every page, and the session is logged on its step when it
 * ends, with how it went. Below, how you focus, each insight with its action.
 */
@Component({
  selector: 'studies-focus',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FocusTomato,
    UiButton,
    UiCard,
    UiColumnChart,
    UiConfirmDialog,
    UiEmptyState,
    UiIcon,
  ],
  host: { '(document:keydown)': 'onKey($event)' },
  templateUrl: './focus-tab.html',
  styleUrls: ['./blocks.css', './focus-tab.css'],
})
export class FocusTab {
  private readonly api = inject(StudiesApi);
  protected readonly timer = inject(FocusTimer);

  readonly data = input.required<StudiesOverviewDto>();
  /** A subject to preselect (`step:<id>`), from Up next. */
  readonly subject = input<string | null>(null);
  readonly changed = output<void>();
  readonly failed = output<string>();
  readonly openPath = output<string>();

  protected readonly table = `url(${TABLE_URL})`;
  protected readonly rules = FOCUS_RULES;
  protected readonly ratings = FOCUS_RATINGS;
  protected readonly topics = STUDY_TOPICS;
  protected readonly topicLabels = STUDY_TOPIC_LABELS;
  protected readonly phaseLabels = FOCUS_PHASE_LABELS;
  protected readonly phaseColors = FOCUS_PHASE_COLORS;
  protected readonly clock = clockText;
  protected readonly duration = duration;
  protected readonly dateText = dateText;
  protected readonly summary = planSummary;
  protected readonly hourLabel = hourLabel;

  protected readonly choice = signal<FocusChoice>(readChoice());
  protected readonly intention = signal('');
  protected readonly busy = signal<string | null>(null);
  protected readonly stopOpen = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly askDone = signal<{ stepId: string; title: string } | null>(
    null,
  );
  /** Your session being written: null for a new one. */
  protected readonly editing = signal<{
    id: string | null;
    form: PresetForm;
  } | null>(null);
  protected readonly removing = signal<FocusPresetDto | null>(null);

  protected readonly view = this.timer.view;
  protected readonly sound = this.timer.sound;
  protected readonly presets = computed(() => this.data().focus.presets);
  protected readonly yours = computed(() =>
    this.presets().filter((p) => !p.builtIn),
  );
  protected readonly preset = computed(
    () =>
      this.presets().find((p) => p.id === this.choice().presetId) ??
      this.presets()[0] ??
      FOCUS_DEFAULTS[1],
  );
  protected readonly subjects = computed(() => sessionSubjects(this.data()));
  protected readonly stats = computed(() => this.data().focus.stats);
  private readonly roundsToday = computed(
    () => this.stats().days.at(-1)?.rounds ?? 0,
  );
  protected readonly insights = computed(() =>
    focusInsights(this.stats(), this.presets(), this.roundsToday()),
  );
  /** This week's basket: a tomato per round (a few, then a count). */
  protected readonly basket = computed(() => {
    const n = this.stats().roundsThisWeek;
    return { shown: Array.from({ length: Math.min(n, 24) }), more: n - 24 };
  });

  /** The running session, as the template draws it. */
  protected readonly running = computed(() => {
    const v = this.view();
    if (!v || v.done) return null;
    const plan = v.run.plan;
    const rounds = Array.from({ length: plan.rounds }, (_, i) => {
      const round = i + 1;
      return {
        round,
        state:
          round <= v.position.roundsDone
            ? 'done'
            : round === v.round &&
                v.kind === 'focus' &&
                !v.countdown &&
                !v.waiting
              ? 'now'
              : 'ahead',
      };
    });
    const next = v.phases[v.position.index + 1];
    return {
      v,
      color: FOCUS_PHASE_COLORS[v.kind],
      time: clockText(v.position.leftMs),
      seconds: Math.ceil(v.position.leftMs / 1000),
      rounds,
      onBreak: v.kind !== 'focus' && !v.countdown && !v.waiting,
      canExtend: canExtend(v),
      next: next ? FOCUS_PHASE_LABELS[next.kind] : 'the end',
    };
  });

  /** The session that ended, waiting to be logged. */
  protected readonly ended = computed(() => {
    const v = this.view();
    if (!v?.done) return null;
    const minutes = focusLogMinutes(v.position.focusMs);
    return {
      v,
      minutes,
      rounds: v.position.roundsDone,
      all: v.position.roundsDone >= v.run.plan.rounds,
      tomatoes: Array.from({ length: v.position.roundsDone }),
    };
  });

  protected readonly dayChart = computed(() => {
    const days = this.stats().days;
    const series: UiChartSeries[] = [
      {
        id: 'rounds',
        label: 'Rounds',
        color: 'var(--viz-focus)',
        values: days.map((d) => d.rounds || null),
      },
    ];
    return { buckets: days.map((d) => d.date), series, rows: days };
  });
  protected readonly hourChart = computed(() => {
    const minutes = this.stats().hours;
    const hours = usedHours(minutes);
    const series: UiChartSeries[] = [
      {
        id: 'minutes',
        label: 'Focus',
        color: 'var(--viz-focus)',
        values: hours.map((h) => minutes[h] || null),
      },
    ];
    return {
      buckets: hours.map(String),
      series,
      rows: hours
        .filter((h) => minutes[h])
        .map((h) => ({ hour: h, minutes: minutes[h] })),
    };
  });
  protected readonly roundsAxis = (v: number) => String(v);
  protected readonly minutesAxis = (v: number) => hours(v);
  protected readonly dayLabel = (key: string) => dateText(key);
  /** The day of the month: 14 columns leave no room for more. */
  protected readonly dayShort = (key: string) => String(Number(key.slice(8)));

  constructor() {
    // A step from Up next becomes the subject of the next session.
    effect(() => {
      const subject = this.subject();
      if (subject) untracked(() => this.setChoice({ subject }));
    });
  }

  // ---- choosing ------------------------------------------------------------

  protected setChoice(patch: Partial<FocusChoice>): void {
    this.choice.update((c) => {
      const next = { ...c, ...patch };
      writeChoice(next);
      return next;
    });
  }

  protected start(presetId?: string): void {
    if (presetId) this.setChoice({ presetId });
    const preset = this.preset();
    const choice = this.choice();
    const subject = subjectOf(choice.subject, this.data());
    this.askDone.set(null);
    this.notice.set(null);
    this.timer.start({
      plan: {
        focus: preset.focus,
        shortBreak: preset.shortBreak,
        longBreak: preset.longBreak,
        rounds: preset.rounds,
        longEvery: preset.longEvery,
      },
      preset: preset.name,
      emoji: preset.emoji,
      title: subject.title,
      stepId: subject.stepId,
      courseId: subject.courseId,
      topic: subject.topic ?? null,
      intention: this.intention().trim() || null,
      autoBreaks: choice.autoBreaks,
      autoFocus: choice.autoFocus,
    });
    this.intention.set('');
    globalThis.scrollTo?.({ top: 0, behavior: 'smooth' });
  }

  protected act(insight: FocusInsight): void {
    const a = insight.action;
    if (a.kind === 'start') this.start();
    else if (a.kind === 'preset') this.start(a.presetId);
    else if (a.kind === 'intention')
      document.getElementById('focus-intention')?.focus();
    else this.planBlock(a.hour);
  }

  /** A study block tomorrow at your best hour, as long as the session you picked. */
  private planBlock(hour: number): void {
    const date = new Date(`${today()}T12:00:00`);
    date.setDate(date.getDate() + 1);
    const day = date.toISOString().slice(0, 10);
    const time = `${String(hour).padStart(2, '0')}:00`;
    const subject = subjectOf(this.choice().subject, this.data());
    const minutes = Math.min(
      240,
      Math.max(15, Math.round(focusTotalMinutes(this.preset()))),
    );
    this.busy.set('block');
    this.api
      .addBlocks({
        blocks: [
          {
            date: day,
            time,
            minutes,
            title: `${this.preset().emoji} ${this.preset().name}: ${subject.title}`,
            stepId: subject.stepId,
          },
        ],
      })
      .subscribe({
        next: () => {
          this.busy.set(null);
          this.notice.set(
            `In your Agenda: ${dateText(day)} at ${time}, ${duration(minutes)}.`,
          );
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.busy.set(null);
          this.failed.emit(errorText(error, 'Could not plan the block.'));
        },
      });
  }

  // ---- running ---------------------------------------------------------------

  /** Space pauses and resumes, outside a text box or a button. */
  protected onKey(event: KeyboardEvent): void {
    if (event.key !== ' ' || event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, button, a, [role="button"]'))
      return;
    const v = this.view();
    if (!v || v.done) return;
    event.preventDefault();
    this.timer.toggle();
  }

  protected stop(): void {
    this.stopOpen.set(false);
    this.timer.stop();
  }

  // ---- logging ---------------------------------------------------------------

  /** Logs the session with how it went (or without), then forgets it. */
  protected log(rating: number | null): void {
    const e = this.ended();
    if (!e || this.busy()) return;
    const run = e.v.run;
    if (!e.minutes) {
      this.timer.clear();
      return;
    }
    this.busy.set('log');
    this.api
      .addSession({
        date: today(),
        minutes: e.minutes,
        stepId: run.stepId,
        courseId: run.courseId,
        topic: (run.topic ?? undefined) as
          (typeof STUDY_TOPICS)[number] | undefined,
        note: null,
        focus: {
          rounds: e.rounds,
          plannedRounds: run.plan.rounds,
          preset: run.preset,
          startedAt: new Date(run.startedAt).toISOString(),
          intention: run.intention,
          rating,
        },
      })
      .subscribe({
        next: () => {
          this.busy.set(null);
          this.timer.clear();
          this.notice.set(`Logged ${duration(e.minutes)} on ${run.title}.`);
          if (run.stepId)
            this.askDone.set({ stepId: run.stepId, title: run.title });
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.busy.set(null);
          this.failed.emit(errorText(error, 'Could not log the session.'));
        },
      });
  }

  protected markDone(stepId: string): void {
    this.askDone.set(null);
    this.api.setStep(stepId, { status: 'done' }).subscribe({
      next: () => this.changed.emit(),
      error: (error: unknown) =>
        this.failed.emit(errorText(error, 'Could not mark the step done.')),
    });
  }

  // ---- your sessions -----------------------------------------------------------

  protected readonly errors = computed(() => {
    const e = this.editing();
    return e ? presetErrors(e.form) : {};
  });
  protected readonly editTotal = computed(() => {
    const e = this.editing();
    return e && !Object.keys(this.errors()).length ? planSummary(e.form) : null;
  });

  protected newPreset(): void {
    this.editing.set({ id: null, form: emptyPresetForm() });
  }

  protected editPreset(p: FocusPresetDto): void {
    this.editing.set({
      id: p.id,
      form: {
        name: p.name,
        emoji: p.emoji,
        focus: p.focus,
        shortBreak: p.shortBreak,
        longBreak: p.longBreak,
        rounds: p.rounds,
        longEvery: p.longEvery,
      },
    });
  }

  protected setForm(patch: Partial<PresetForm>): void {
    this.editing.update((e) =>
      e ? { ...e, form: { ...e.form, ...patch } } : e,
    );
  }

  protected savePreset(): void {
    const e = this.editing();
    if (!e || Object.keys(this.errors()).length || this.busy()) return;
    this.busy.set('preset');
    const done = (id: string | null) => {
      this.busy.set(null);
      this.editing.set(null);
      if (id) this.setChoice({ presetId: id });
      this.changed.emit();
    };
    const fail = (error: unknown) => {
      this.busy.set(null);
      this.failed.emit(errorText(error, 'Could not save the session.'));
    };
    if (e.id)
      this.api
        .updateFocusPreset(e.id, e.form)
        .subscribe({ next: () => done(null), error: fail });
    else
      this.api
        .addFocusPreset(e.form)
        .subscribe({ next: (p) => done(p.id), error: fail });
  }

  protected removePreset(p: FocusPresetDto): void {
    this.busy.set('remove');
    this.api.removeFocusPreset(p.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.removing.set(null);
        if (this.choice().presetId === p.id)
          this.setChoice({ presetId: DEFAULT_CHOICE.presetId });
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.failed.emit(errorText(error, 'Could not remove the session.'));
      },
    });
  }

  /** Whole minutes of focus. */
  protected mins(ms: number): number {
    return Math.round(ms / 60_000);
  }

  protected num(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }
}
