// Serves the island's areas (apps/mfe-*) and the documents app from their
// builds, for `npm run dev` (and so `npm start`). Nx runs it as `shell:serve-areas`.
//
// Why: an Angular dev server per area costs 1 to 1.5 GB of memory. Sixteen of
// them (fifteen areas and documents) need about 20 GB, so on a normal machine
// some were killed at random and the terminal crawled. Here one small Node
// process serves every area's build on its usual port, with the same /api
// proxy its dev server had. infra/dev/area-builder.mjs keeps those builds up
// to date; this pane prints what it does.
//
// The areas named in LIFE_ISLAND_LIVE (`npm run dev -- money`) are left to
// their own dev server, for live reload while you code them.
import {
  createReadStream,
  existsSync,
  readFileSync,
  statSync,
  watchFile,
} from 'node:fs';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  AREAS_LOG,
  MARK,
  appPort,
  liveFromEnv,
  root,
  servedApps,
} from './areas.mjs';

/** The app's proxy.conf.json, as [prefix, rule], longest prefix first. */
function proxyRules(app) {
  const file = join(root, 'apps', app, 'proxy.conf.json');
  if (!existsSync(file)) return [];
  const rules = JSON.parse(readFileSync(file, 'utf8'));
  return Object.entries(rules).sort(([a], [b]) => b.length - a.length);
}

/** Applies a dev-server `pathRewrite` ({ "^/api/money": "" }) to a path. */
export function rewritePath(path, pathRewrite = {}) {
  let out = path;
  for (const [from, to] of Object.entries(pathRewrite))
    out = out.replace(new RegExp(from), to);
  return out.startsWith('/') ? out : `/${out}`;
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
};

function proxy(req, res, rule, path) {
  const target = new URL(rule.target);
  const upstream = http.request(
    {
      hostname: target.hostname,
      port: target.port,
      method: req.method,
      path: rewritePath(path, rule.pathRewrite),
      headers: rule.changeOrigin
        ? { ...req.headers, host: target.host }
        : req.headers,
    },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent)
      res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`${rule.target} is not reachable`);
  });
  req.pipe(upstream);
}

function serveFile(res, file) {
  res.writeHead(200, {
    'content-type':
      TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    // Always ask again: a rebuild replaces the files.
    'cache-control': 'no-cache',
  });
  createReadStream(file).pipe(res);
}

function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** One app's server: its build (index.html for its routes) and its proxy. */
export function appServer(app, isBuilding = () => false) {
  const dir = join(root, 'dist', 'apps', app, 'browser');
  const rules = proxyRules(app);
  return http.createServer((req, res) => {
    // The shell, on another port, loads each area's files.
    res.setHeader('access-control-allow-origin', '*');
    if (req.method === 'OPTIONS') {
      res.setHeader('access-control-allow-headers', '*');
      res.setHeader('access-control-allow-methods', '*');
      res.writeHead(204).end();
      return;
    }
    const url = new URL(req.url ?? '/', 'http://localhost');
    const rule = rules.find(
      ([prefix]) =>
        url.pathname === prefix || url.pathname.startsWith(`${prefix}/`),
    );
    if (rule) return proxy(req, res, rule[1], url.pathname + url.search);

    let path;
    try {
      path = normalize(decodeURIComponent(url.pathname));
    } catch {
      return res.writeHead(400).end();
    }
    const file = join(dir, path);
    if (!file.startsWith(dir + sep) && file !== dir)
      return res.writeHead(403).end();
    if (isFile(file)) return serveFile(res, file);
    const index = join(dir, 'index.html');
    if (!extname(path) && isFile(index)) return serveFile(res, index);
    const building = isBuilding();
    res.writeHead(building ? 503 : 404, {
      'content-type': 'text/plain; charset=utf-8',
    });
    res.end(
      building
        ? `${app} is still building: reload in a moment.`
        : `Not found: ${url.pathname}`,
    );
  });
}

/** Whether the island was announced ready (later builds only ask for a refresh). */
let announced = false;

/** Whether something answers HTTP at `url` (any status counts). */
function answers(url) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 2000 }, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(false));
  });
}

/** The shell, every area and every service behind the shell's and documents' /api proxies. */
function islandAddresses(apps) {
  const addresses = new Map([['shell', 'http://localhost:4200/']]);
  for (const app of apps)
    addresses.set(app, `http://localhost:${appPort(app)}/`);
  for (const app of ['shell', 'documents'])
    for (const [prefix, rule] of proxyRules(app))
      addresses.set(prefix.replace(/^\/api\//, 'svc-'), rule.target);
  return addresses;
}

/**
 * Waits until the shell, the areas and the services all answer, then says so
 * once, in words the Nx screen marks this task "ready" on, and opens the island
 * in the browser (LIFE_ISLAND_OPEN=false turns that off).
 */
async function announceWhenReady(apps) {
  const addresses = islandAddresses(apps);
  let lastReport = Date.now();
  for (;;) {
    const results = await Promise.all(
      [...addresses].map(async ([name, url]) => [name, await answers(url)]),
    );
    const waiting = results.filter(([, up]) => !up).map(([name]) => name);
    if (waiting.length === 0) break;
    if (Date.now() - lastReport > 15_000) {
      console.log(`Still starting: ${waiting.join(', ')}`);
      lastReport = Date.now();
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  console.log('');
  console.log('  ✔ Life Island is ready: http://localhost:4200');
  console.log('');
  if (process.env['LIFE_ISLAND_OPEN'] !== 'false')
    openBrowser('http://localhost:4200');
}

function openBrowser(url) {
  const [command, args] =
    process.platform === 'win32'
      ? ['cmd', ['/c', 'start', '', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];
  try {
    spawn(command, args, { stdio: 'ignore', detached: true })
      .on('error', () => undefined)
      .unref();
  } catch {
    // No browser to open (a server, a container): the address is printed above.
  }
}

/** Prints AREAS_LOG as it grows, and tracks whether a build is running. */
function followLog(onState, onBuilt) {
  let offset = 0;
  const read = () => {
    if (!existsSync(AREAS_LOG)) return;
    const text = readFileSync(AREAS_LOG, 'utf8');
    if (text.length < offset) offset = 0; // a new `npm run dev` started it over
    const fresh = text.slice(offset);
    offset = text.length;
    for (const line of fresh.split(/\r?\n/)) {
      if (line === MARK.building) {
        onState(true);
        console.log('Building the areas that changed…');
      } else if (line.startsWith(MARK.built)) {
        onState(false);
        console.log(
          `Areas up to date (${line.slice(MARK.built.length).trim()}).` +
            (announced ? ' Refresh the page to see the changes.' : ''),
        );
        onBuilt();
      } else if (line === MARK.failed) {
        onState(false);
        console.log(
          'Some areas did not build: the error is above. Fix it and save; they build again.',
        );
      } else if (line.trim()) console.log(line);
    }
  };
  read();
  watchFile(AREAS_LOG, { interval: 500 }, read);
}

function main() {
  const live = liveFromEnv();
  const apps = servedApps().filter((app) => !live.has(app));
  let building = existsSync(AREAS_LOG);
  for (const app of apps) {
    const port = appPort(app);
    appServer(app, () => building)
      .on('error', (error) => {
        console.error(
          `${app}: cannot listen on port ${port} (${error.code ?? error.message}). ` +
            'Another `npm run dev` or `nx serve` may still be running: stop it and start again.',
        );
        process.exit(1);
      })
      .listen(port, 'localhost');
  }
  console.log(
    `Serving ${apps.length} areas from their builds` +
      (live.size ? `; live dev server for ${[...live].join(', ')}` : '') +
      '.',
  );
  followLog(
    (state) => (building = state),
    () => {
      if (announced) return;
      announced = true;
      void announceWhenReady(apps);
    },
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
