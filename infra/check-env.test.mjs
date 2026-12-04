// node --test infra/ (npm run test:infra): the checks npm run dev makes on .env.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitGluedLines } from './check-env.mjs';

const known = [
  'FAKE_QUOTA_PERIOD_MINUTES',
  'NODE_ENV',
  'AUTH_DEV_BYPASS',
  'PARSER',
];

test('puts two settings glued on one line back on their own lines', () => {
  const { text, split } = splitGluedLines(
    'PARSER=claude\nFAKE_QUOTA_PERIOD_MINUTES=60NODE_ENV=development\nAUTH_DEV_BYPASS=true\n',
    known,
  );
  assert.equal(
    text,
    'PARSER=claude\nFAKE_QUOTA_PERIOD_MINUTES=60\nNODE_ENV=development\nAUTH_DEV_BYPASS=true\n',
  );
  assert.deepEqual(split, ['NODE_ENV']);
});

test('splits a chain of glued settings and keeps Windows line ends', () => {
  const { text, split } = splitGluedLines(
    'FAKE_QUOTA_PERIOD_MINUTES=60NODE_ENV=developmentAUTH_DEV_BYPASS=true\r\n',
    known,
  );
  assert.equal(
    text,
    'FAKE_QUOTA_PERIOD_MINUTES=60\r\nNODE_ENV=development\r\nAUTH_DEV_BYPASS=true\r\n',
  );
  assert.deepEqual(split, ['NODE_ENV', 'AUTH_DEV_BYPASS']);
});

test('leaves a healthy file, comments and quoted values alone', () => {
  const healthy = [
    '# NODE_ENV=production in a comment',
    'PARSER="see NODE_ENV=x"',
    'MAIL_FROM=Life Island <island@localhost>',
    'UNKNOWN=abcNOT_A_KEY=1',
    'NODE_ENV=development',
    '',
  ].join('\n');
  assert.deepEqual(splitGluedLines(healthy, known), {
    text: healthy,
    split: [],
  });
});
