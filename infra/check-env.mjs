// Runs before `npm run dev` (and so `npm start`), on your own machine only:
// makes sure `.env` lets the island start. Without it, or with a `.env` made
// before sign-in existed, every service refuses to start (no INTERNAL_TOKEN,
// no AUTH_DEV_BYPASS) and every page lands on the sign-in page.
//
// - No `.env`: copies `.env.example`, the safe local defaults.
// - A `.env` with neither the dev bypass nor the real sign-in: adds
//   NODE_ENV=development and AUTH_DEV_BYPASS=true, as `.env.example` has them.
// - The bypass without NODE_ENV (the services refuse it): adds NODE_ENV=development.
//
// - Two settings glued on one line (`FAKE_QUOTA_PERIOD_MINUTES=60NODE_ENV=development`,
//   from a missing line break when something was added by hand or by a tool):
//   splits them back onto their own lines, keeping a copy in `.env.bak`. A glued
//   number stops the service that reads it (the parse worker) at startup.
//
// It never runs in production: the deploy builds its own environment
// (infra/production-env.mjs), which drops AUTH_DEV_BYPASS, and the services
// refuse the bypass outside NODE_ENV=development anyway.
import {
  copyFileSync,
  existsSync,
  readFileSync,
  appendFileSync,
  writeFileSync,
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

/**
 * Splits settings glued onto one line back onto their own lines: a value that
 * contains `KEY=` for a key `.env.example` knows, as in
 * `FAKE_QUOTA_PERIOD_MINUTES=60NODE_ENV=development`. Returns the fixed text
 * and the keys it split off; comments and other lines are kept as they are.
 */
export function splitGluedLines(text, known) {
  const names = [...known].sort((a, b) => b.length - a.length);
  const glued = new RegExp(`(${names.join('|')})=`);
  const split = [];
  const lines = text.split(/(?<=\n)/).flatMap((raw) => {
    const eol = raw.match(/\r?\n$/)?.[0] ?? '';
    let line = raw.slice(0, raw.length - eol.length);
    const out = [];
    for (;;) {
      const match = /^(\s*[A-Z0-9_]+=)(.*)$/.exec(line);
      if (!match) break;
      const hit = glued.exec(match[2]);
      // Only a key glued straight after the value: `60NODE_ENV=`, not `a b NODE_ENV=`.
      if (!hit || /\s|["'#]/.test(match[2].slice(0, hit.index))) break;
      out.push(match[1] + match[2].slice(0, hit.index));
      split.push(hit[1]);
      line = match[2].slice(hit.index);
    }
    out.push(line);
    return out.map((l, i) => l + (i < out.length - 1 ? eol || '\n' : eol));
  });
  return { text: lines.join(''), split };
}

/** What to add to a `.env` so the services start, or null when it is fine. */
export function missingSignIn(text) {
  const keys = envKeys(text);
  const nodeEnv = keys.get('NODE_ENV');
  // The bypass alone is refused: it needs NODE_ENV=development next to it.
  if (keys.get('AUTH_DEV_BYPASS') && !keys.get('INTERNAL_TOKEN')) {
    if (nodeEnv) return null;
    return [
      '',
      '# Added by npm run dev (infra/check-env.mjs): AUTH_DEV_BYPASS works only with this.',
      'NODE_ENV=development',
      '',
    ].join('\n');
  }
  if (keys.get('AUTH_DEV_BYPASS') || keys.get('INTERNAL_TOKEN')) return null;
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
  let text = readFileSync(env, 'utf8');
  const known = envKeys(readFileSync(join(root, '.env.example'), 'utf8'));
  const glued = splitGluedLines(text, known.keys());
  if (glued.split.length) {
    copyFileSync(env, join(root, '.env.bak'));
    writeFileSync(env, glued.text);
    text = glued.text;
    console.log(
      `.env had settings glued onto one line: put ${glued.split.join(', ')} back on ${
        glued.split.length === 1 ? 'its own line' : 'their own lines'
      } (copy of the old file in .env.bak).`,
    );
  }
  const add = missingSignIn(text);
  if (add) {
    appendFileSync(env, (text.endsWith('\n') ? '' : '\n') + add);
    console.log(
      `.env would stop every service at startup: added ${add
        .split('\n')
        .filter((l) => l && !l.startsWith('#'))
        .join(' and ')} (local only).`,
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
