// What `npm run dev` knows about the areas (apps/mfe-*) and the documents app:
// which ones exist, their ports, and which file changes can change their build.
// Used by infra/dev.mjs, infra/dev/area-builder.mjs and infra/dev/serve-areas.mjs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const root = join(import.meta.dirname, '..', '..');

/** Where the area builds write their progress; shell:serve-areas shows it. */
export const AREAS_LOG = join(root, 'tmp', 'dev', 'areas.log');

/** Lines of AREAS_LOG that are state, not build output. */
export const MARK = {
  building: '[areas] building',
  built: '[areas] built',
  failed: '[areas] failed',
};

/** Nx's own CLI script, run with this Node: no shell, the same on Windows. */
export const nxBin = (() => {
  const pkg = join(root, 'node_modules', 'nx', 'package.json');
  return join(pkg, '..', JSON.parse(readFileSync(pkg, 'utf8')).bin.nx);
})();

/** Every area the shell loads (its federation manifest), plus the documents app. */
export function servedApps(rootDir = root) {
  const manifest = JSON.parse(
    readFileSync(
      join(rootDir, 'apps', 'shell', 'public', 'federation.manifest.json'),
      'utf8',
    ),
  );
  return [...Object.keys(manifest), 'documents'];
}

/** The port an app's dev server uses, read from its project.json. */
export function appPort(app, rootDir = root) {
  const project = JSON.parse(
    readFileSync(join(rootDir, 'apps', app, 'project.json'), 'utf8'),
  );
  const port =
    project.targets['serve-original']?.options?.port ??
    project.targets.serve?.options?.port;
  if (!Number.isInteger(port) || port <= 0)
    throw new Error(`${app}: no dev server port in its project.json`);
  return port;
}

/** The areas named in LIFE_ISLAND_LIVE, which run their own dev server. */
export function liveFromEnv(env = process.env) {
  return new Set(
    (env['LIFE_ISLAND_LIVE'] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/** Whether a changed file (relative to the workspace) can change an area's build. */
export function affectsAreas(relativePath) {
  const parts = relativePath.split(/[\\/]/);
  if (parts[0] !== 'apps' && parts[0] !== 'libs') return false;
  if (parts[0] === 'apps' && !/^(mfe-|documents$)/.test(parts[1] ?? ''))
    return false;
  if (
    parts.some((p) =>
      ['node_modules', 'dist', '.angular', 'out-tsc', '.nx'].includes(p),
    )
  )
    return false;
  return !/\.(spec|test)\.ts$/.test(relativePath);
}
