import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  FOCUS_PHASE_LABELS,
  type FocusPhaseKind,
} from '@life-island/contracts';
import {
  FOCUS_CUES_KEY,
  FOCUS_EVENT,
  FOCUS_SESSION_KEY,
  FOCUS_SOUND_DEFAULT,
  FOCUS_SOUND_KEY,
  advance,
  dueCue,
  extendRun,
  focusView,
  pauseRun,
  resumeRun,
  skipBreak,
  startRun,
  stopRun,
  type FocusCue,
  type FocusSound,
  type FocusStart,
  type FocusView,
  type RunningFocus,
} from './focus-clock';

/*
 * The focus timer of the island: one session at a time, kept in the
 * browser, so the chip in the top bar and the Focus tab of Studies show the
 * same clock in every tab. Whichever page ticks first moves it on and says
 * the cue; the cue's key in storage keeps it from being said twice.
 */

const TICK_MS = 250;

function read<T>(key: string): T | null {
  try {
    const text = globalThis.localStorage?.getItem(key);
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or off: the timer lives in this page only.
  }
}

/** Takes the cue for this page if no page or tab said it already. */
function claimCue(key: string): boolean {
  const said = read<string[]>(FOCUS_CUES_KEY) ?? [];
  if (said.includes(key)) return false;
  write(FOCUS_CUES_KEY, [...said, key].slice(-40));
  return true;
}

/**
 * Ticks from a worker where one can run: a hidden tab's timers slow down to
 * once a minute, a worker's do not, so the cues still land on time while you
 * study in another window.
 */
function ticker(ms: number, tick: () => void): () => void {
  try {
    const source = `setInterval(() => postMessage(0), ${ms});`;
    const url = URL.createObjectURL(
      new Blob([source], { type: 'text/javascript' }),
    );
    const worker = new Worker(url);
    worker.onmessage = tick;
    return () => {
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = setInterval(tick, ms);
    return () => clearInterval(id);
  }
}

@Injectable({ providedIn: 'root' })
export class FocusTimer {
  private readonly session = signal<RunningFocus | null>(
    read<RunningFocus>(FOCUS_SESSION_KEY),
  );
  private readonly now = signal(Date.now());
  private readonly soundSettings = signal<FocusSound>({
    ...FOCUS_SOUND_DEFAULT,
    ...read<Partial<FocusSound>>(FOCUS_SOUND_KEY),
  });
  private stopTicking: (() => void) | null = null;
  private pending: ReturnType<typeof setTimeout>[] = [];
  private audio: AudioContext | null = null;

  /** The running session, or null. */
  readonly run = this.session.asReadonly();
  readonly sound = this.soundSettings.asReadonly();
  /** The browser kept the sound off until you touch the page. */
  readonly soundBlocked = signal(false);

  readonly view = computed<FocusView | null>(() => {
    const run = this.session();
    return run ? focusView(run, this.now()) : null;
  });

  constructor() {
    const sync = () => {
      const old = this.session();
      const next = read<RunningFocus>(FOCUS_SESSION_KEY);
      if (JSON.stringify(old) === JSON.stringify(next)) return;
      // Paused, stopped or moved on elsewhere: a countdown here is wrong now.
      if (
        !next ||
        next.id !== old?.id ||
        next.pausedAt !== null ||
        next.pausedMs !== old.pausedMs ||
        JSON.stringify(next.extraMs) !== JSON.stringify(old.extraMs)
      )
        this.cancelCues();
      this.session.set(next);
      this.ensureTicking();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === FOCUS_SESSION_KEY) sync();
      if (e.key === FOCUS_SOUND_KEY)
        this.soundSettings.set({
          ...FOCUS_SOUND_DEFAULT,
          ...read<Partial<FocusSound>>(FOCUS_SOUND_KEY),
        });
    };
    const onLocal = () => sync();
    const unlock = () => {
      if (this.session() && this.soundBlocked()) void this.unlockSound();
    };
    globalThis.addEventListener?.('storage', onStorage);
    globalThis.addEventListener?.(FOCUS_EVENT, onLocal);
    globalThis.addEventListener?.('pointerdown', unlock, { capture: true });
    globalThis.addEventListener?.('keydown', unlock, { capture: true });
    this.ensureTicking();
    inject(DestroyRef).onDestroy(() => {
      globalThis.removeEventListener?.('storage', onStorage);
      globalThis.removeEventListener?.(FOCUS_EVENT, onLocal);
      globalThis.removeEventListener?.('pointerdown', unlock, {
        capture: true,
      });
      globalThis.removeEventListener?.('keydown', unlock, { capture: true });
      this.stopTicking?.();
      this.cancelCues();
    });
  }

  // ------------------------------------------------------------ actions

  start(start: FocusStart): void {
    void this.unlockSound();
    const id = globalThis.crypto?.randomUUID?.() ?? String(Date.now());
    this.save(startRun(start, Date.now(), id));
  }

  pause(): void {
    this.update((run, now) => pauseRun(run, now));
    this.cancelCues();
  }

  /** Resumes a pause, or starts the phase that waits for your tap. */
  resume(): void {
    void this.unlockSound();
    this.update((run, now) => resumeRun(run, now));
  }

  toggle(): void {
    const v = this.view();
    if (!v || v.done) return;
    if (v.paused || v.waiting) this.resume();
    else this.pause();
  }

  skip(): void {
    this.cancelCues();
    this.update((run, now) => skipBreak(run, now));
  }

  extend(): void {
    this.cancelCues();
    this.update((run, now) => extendRun(run, now));
  }

  stop(): void {
    this.cancelCues();
    this.update((run, now) => stopRun(run, now));
  }

  /** Forgets the session (once it is logged, or to throw it away). */
  clear(): void {
    this.cancelCues();
    this.save(null);
  }

  setSound(change: Partial<FocusSound>): void {
    const next = { ...this.soundSettings(), ...change };
    this.soundSettings.set(next);
    write(FOCUS_SOUND_KEY, next);
  }

  /** Plays a short cue, so you can hear the voice and volume. */
  testSound(): void {
    void this.unlockSound();
    this.chime();
    this.say('Study');
  }

  async unlockSound(): Promise<void> {
    const ctx = this.context();
    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Still blocked: the hint stays.
      }
    }
    this.soundBlocked.set(!!ctx && ctx.state !== 'running');
  }

  // --------------------------------------------------------------- clock

  private update(change: (run: RunningFocus, now: number) => RunningFocus) {
    const run = this.session();
    if (!run) return;
    const next = change(run, Date.now());
    if (next !== run) this.save(next);
  }

  private save(run: RunningFocus | null): void {
    this.session.set(run);
    this.now.set(Date.now());
    write(FOCUS_SESSION_KEY, run);
    globalThis.dispatchEvent?.(new CustomEvent(FOCUS_EVENT));
    this.ensureTicking();
  }

  /** Ticks while there is a session, and only then. */
  private ensureTicking(): void {
    if (typeof window === 'undefined') return;
    const run = this.session();
    if (!run) {
      this.stopTicking?.();
      this.stopTicking = null;
      return;
    }
    if (this.stopTicking) return;
    this.stopTicking = ticker(TICK_MS, () => this.tick());
    // A page opened mid-session has no sound until you touch it.
    const ctx = run.endedAt === null ? this.context() : null;
    if (ctx && ctx.state !== 'running') this.soundBlocked.set(true);
  }

  private tick(): void {
    const now = Date.now();
    this.now.set(now);
    const run = this.session();
    if (!run) return;
    const next = advance(run, now);
    if (next !== run) this.save(next);
    const cue = dueCue(next, now);
    if (cue && claimCue(cue.key)) this.play(cue);
  }

  // --------------------------------------------------------------- sound

  private play(cue: FocusCue): void {
    if (cue.kind === 'end') {
      this.chime(true);
      this.say('Session done. Well done!');
      return;
    }
    if (cue.kind === 'wait') {
      this.chime();
      this.say(cue.phase === 'focus' ? 'Break over.' : 'Round done.');
      return;
    }
    this.countdown(cue.phase, cue.leftMs);
  }

  /** "Study, 3, 2, 1, GO", timed so "GO" lands as the phase starts. */
  private countdown(phase: FocusPhaseKind, leftMs: number): void {
    const steps: [number, string][] = [
      [leftMs - 4_500, FOCUS_PHASE_LABELS[phase]],
      [leftMs - 3_000, '3'],
      [leftMs - 2_000, '2'],
      [leftMs - 1_000, '1'],
      [leftMs, 'GO'],
    ];
    for (const [at, word] of steps) {
      // The label is said even when the cue came a little late.
      if (at < -200 && word !== FOCUS_PHASE_LABELS[phase]) continue;
      this.pending.push(
        setTimeout(
          () => {
            if (word === 'GO') this.chime();
            this.say(word);
          },
          Math.max(0, at),
        ),
      );
    }
  }

  private cancelCues(): void {
    for (const id of this.pending) clearTimeout(id);
    this.pending = [];
    globalThis.speechSynthesis?.cancel();
  }

  private say(text: string): void {
    const { voice, volume } = this.soundSettings();
    const synth = globalThis.speechSynthesis;
    if (!voice || !synth || typeof SpeechSynthesisUtterance === 'undefined')
      return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.volume = volume;
    u.rate = 1.05;
    const english = synth
      .getVoices()
      .find((v) => v.lang?.startsWith('en') && v.localService);
    if (english) u.voice = english;
    u.onerror = (e) => {
      if (e.error === 'not-allowed') this.soundBlocked.set(true);
    };
    synth.speak(u);
  }

  /** Two soft notes; three rising ones for the end of a session. */
  private chime(end = false): void {
    const { chime, volume } = this.soundSettings();
    const ctx = this.context();
    if (!chime || !ctx || !volume) return;
    if (ctx.state !== 'running') {
      this.soundBlocked.set(true);
      return;
    }
    const notes = end ? [523.25, 659.25, 783.99] : [659.25, 880];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25 * volume, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.65);
    });
  }

  private context(): AudioContext | null {
    if (this.audio) return this.audio;
    const Ctx = globalThis.AudioContext;
    if (!Ctx) return null;
    try {
      this.audio = new Ctx();
    } catch {
      return null;
    }
    return this.audio;
  }
}
