// Builds the areas that `npm run dev` serves from their builds, at start and
// again whenever a file they are built from changes (an edit, a pull).
//
// It runs next to the Nx run that serves everything, not inside it: Nx refuses
// a task that starts another Nx run of tasks it already runs (contracts:build).
// So it runs only the area builds, never a task the other run also has.
// `nx build:development` is cached, so only the areas whose inputs changed are
// built, at most two at a time to keep memory low. What it does (and a failed
// build's output) goes to AREAS_LOG, which shell:serve-areas prints in its own
// pane of the Nx screen.
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, watch, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { AREAS_LOG, MARK, affectsAreas, nxBin, root } from './areas.mjs';

function log(line) {
  appendFileSync(AREAS_LOG, `${line}\n`);
}

/** Starts building `apps` now and on every change; returns a stop function. */
export function startAreaBuilder(apps) {
  mkdirSync(dirname(AREAS_LOG), { recursive: true });
  writeFileSync(AREAS_LOG, '');
  if (apps.length === 0) return () => undefined;

  let child;
  let timer;
  let again = false;
  let stopped = false;

  const build = (parallel) => {
    if (child) {
      again = true;
      return;
    }
    const started = Date.now();
    log(MARK.building);
    child = spawn(
      process.execPath,
      [
        nxBin,
        'run-many',
        '-t',
        'build',
        '-c',
        'development',
        '-p',
        apps.join(','),
        `--parallel=${parallel}`,
        // Only the areas themselves: the libs they use are compiled from source
        // (tsconfig.angular.json), while the Nx run next to this one builds the
        // libs the services need (contracts:build). Both building them at once
        // wrote the same dist folder together and broke each other.
        '--exclude-task-dependencies',
        '--output-style=static-failures-only',
      ],
      {
        cwd: root,
        stdio: ['ignore', 'pipe', 'pipe'],
        // No daemon: two Nx processes starting one at the same moment race for it.
        env: {
          ...process.env,
          NX_TUI: 'false',
          NX_DAEMON: 'false',
          FORCE_COLOR: '0',
        },
      },
    );
    // Only a failed run's output is worth reading: keep it until the run ends.
    const output = [];
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.on('data', (chunk) => output.push(chunk));
    child.on('exit', (code) => {
      child = undefined;
      if (stopped) return;
      const seconds = Math.round((Date.now() - started) / 1000);
      if (code !== 0) appendFileSync(AREAS_LOG, Buffer.concat(output));
      log(code === 0 ? `${MARK.built} ${seconds}s` : MARK.failed);
      if (again) {
        again = false;
        build(1);
      }
    });
  };

  build(2);
  const watchers = ['apps', 'libs'].map((dir) =>
    watch(join(root, dir), { recursive: true }, (_event, file) => {
      if (!file || !affectsAreas(join(dir, file.toString()))) return;
      clearTimeout(timer);
      timer = setTimeout(() => build(1), 1000);
    }),
  );

  return () => {
    stopped = true;
    clearTimeout(timer);
    for (const w of watchers) w.close();
    child?.kill();
  };
}
