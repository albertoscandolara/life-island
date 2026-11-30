// `npm run dev [area…]` (and `npm start [-- area…]`): serves the island on your machine.
//
// - Every service (apps/svc-*) and the shell run as always.
// - The areas and the documents app are built (infra/dev/area-builder.mjs, cached
//   by Nx, rebuilt when their files change) and one small process serves them
//   (shell:serve-areas). An Angular dev server per area needed about 20 GB.
// - The areas you name get their own Angular dev server instead, with live
//   reload: `npm run dev -- money cars`, `npm start -- documents`. `all` gives
//   every area one, as before.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { pathToFileURL } from 'node:url';
import { startAreaBuilder } from './dev/area-builder.mjs';
import { nxBin, root, servedApps } from './dev/areas.mjs';

/** Turns `money`, `mfe-money` or `documents` into project names; throws on an unknown one. */
export function liveApps(args, apps = servedApps(root)) {
  if (args.includes('all')) return apps;
  return args.map((arg) => {
    const name = arg.trim().toLowerCase();
    const app = apps.find((a) => a === name || a === `mfe-${name}`);
    if (!app)
      throw new Error(
        `Unknown area "${arg}". Name one of: ${apps
          .map((a) => a.replace(/^mfe-/, ''))
          .join(', ')}, or all.`,
      );
    return app;
  });
}

function main() {
  let live;
  try {
    live = liveApps(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  const built = servedApps(root).filter((app) => !live.includes(app));
  const stopBuilder = startAreaBuilder(built);

  // The services' builds (tsc) are light: run more of them at once than Nx's default 3.
  const parallel = Math.min(8, Math.max(3, availableParallelism() - 2));
  const nx = spawn(
    process.execPath,
    [
      nxBin,
      'run-many',
      '-t',
      'serve',
      'serve-areas',
      '-p',
      'svc-*',
      'shell',
      ...live,
      `--parallel=${parallel}`,
    ],
    {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, LIFE_ISLAND_LIVE: live.join(',') },
    },
  );
  // Ctrl+C reaches Nx too: wait for it to stop every task before returning the prompt.
  process.on('SIGINT', () => undefined);
  nx.on('exit', (code, signal) => {
    stopBuilder();
    process.exit(code ?? (signal ? 1 : 0));
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
