import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LiFocusChip } from './focus-chip';
import { FOCUS_SESSION_KEY, startRun, stopRun } from './focus-clock';

const start = {
  plan: { focus: 25, shortBreak: 5, longBreak: 15, rounds: 4, longEvery: 4 },
  preset: 'Classic Pomodoro',
  emoji: '🍅',
  title: 'AI Fluency',
  stepId: null,
  courseId: null,
  topic: null,
  intention: null,
  autoBreaks: true,
  autoFocus: false,
};

describe('LiFocusChip', () => {
  afterEach(() => localStorage.removeItem(FOCUS_SESSION_KEY));

  function render() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(LiFocusChip);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows nothing without a session', () => {
    expect(render().querySelector('a')).toBeNull();
  });

  it('shows the phase and the time, and links to the session', () => {
    const now = Date.now();
    localStorage.setItem(
      FOCUS_SESSION_KEY,
      JSON.stringify(startRun(start, now - 4_500 - 60_000, 'run')),
    );
    const link = render().querySelector('a');
    expect(link?.getAttribute('href')).toBe('/studies?tab=focus');
    expect(link?.textContent).toContain('Study');
    expect(link?.textContent).toMatch(/2[34]:\d\d/);
    expect(link?.getAttribute('aria-label')).toContain('round 1 of 4');
  });

  it('asks to log a session that ended', () => {
    const now = Date.now();
    const run = stopRun(startRun(start, now - 20 * 60_000, 'run'), now);
    localStorage.setItem(FOCUS_SESSION_KEY, JSON.stringify(run));
    expect(render().querySelector('a')?.textContent).toContain('Done · log it');
  });
});
