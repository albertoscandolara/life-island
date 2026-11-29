// Runs before `npm run dev` (and so `npm start`), on your own machine only:
// makes sure `.env` lets the island start. Without it, or with a `.env` made
// before sign-in existed, every service refuses to start (no INTERNAL_TOKEN,
// no AUTH_DEV_BYPASS) and every page lands on the sign-in page.
//
// - No `.env`: copies `.env.example`, the safe local defaults.
// - A `.env` with neither the dev bypass nor the real sign-in: adds
//   NODE_ENV=development and AUTH_DEV_BYPASS=true, as `.env.example` has them.
//
// It never runs in production: the deploy builds its own environment
// (infra/production-env.mjs), which drops AUTH_DEV_BYPASS, and the services
// refuse the bypass outside NODE_ENV=development anyway.
import {
  copyFileSync,
  existsSync,
  readFileSync,
  appendFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The keys a `.env` sets (comments and blank lines left out). */
export function envKeys(text) {
  const keys = new Map();
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=(.*)$/.exec(line);
    if (match) keys.set(match[1], match[2].trim());
  }
  return keys;
}

/** What to add to a `.env` so the services start, or null when it is fine. */
export function missingSignIn(text) {
  const keys = envKeys(text);
  if (keys.get('AUTH_DEV_BYPASS') || keys.get('INTERNAL_TOKEN')) return null;
  const nodeEnv = keys.get('NODE_ENV');
  if (nodeEnv && nodeEnv !== 'development') return null;
  return [
    '',
    '# Added by npm run dev (infra/check-env.mjs): skip sign-in on this machine,',
    '# as the local owner. Remove both lines to try the real sign-in (docs/security.md).',
    ...(nodeEnv ? [] : ['NODE_ENV=development']),
    'AUTH_DEV_BYPASS=true',
    '',
  ].join('\n');
}

function main() {
  const root = join(import.meta.dirname, '..');
  const env = join(root, '.env');
  if (!existsSync(env)) {
    copyFileSync(join(root, '.env.example'), env);
    console.log('No .env yet: copied .env.example (safe local defaults).');
    return;
  }
  const text = readFileSync(env, 'utf8');
  const add = missingSignIn(text);
  if (add) {
    appendFileSync(env, (text.endsWith('\n') ? '' : '\n') + add);
    console.log(
      '.env had no sign-in setup, so every service would refuse to start: added AUTH_DEV_BYPASS=true (local only).',
    );
    return;
  }
  const keys = envKeys(text);
  if (!keys.get('AUTH_DEV_BYPASS') && !keys.get('INTERNAL_TOKEN'))
    console.warn(
      `.env sets NODE_ENV=${keys.get('NODE_ENV')} and no sign-in: the services will not start. See docs/getting-started.md.`,
    );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
