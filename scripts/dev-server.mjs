import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import registerHandler from '../api/register.js';
import statusHandler from '../api/status.js';
import serverStatusHandler from '../api/server-status.js';
import configHandler from '../api/config.js';
import adminLoginHandler from '../api/admin/login.js';
import adminLogoutHandler from '../api/admin/logout.js';
import adminSessionHandler from '../api/admin/session.js';
import adminSubmissionsHandler from '../api/admin/submissions.js';
import adminConfigHandler from '../api/admin/config.js';
import adminAutoAccHandler from '../api/admin/auto-acc.js';
import adminConsoleHandler from '../api/admin/console.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const rootDir = path.resolve(__dirname, '..');
const envPath = path.join(rootDir, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(k in process.env)) process.env[k] = v;
  }
}

const ROUTES = new Map([
  ['/api/register', registerHandler],
  ['/api/status', statusHandler],
  ['/api/server-status', serverStatusHandler],
  ['/api/config', configHandler],
  ['/api/admin/login', adminLoginHandler],
  ['/api/admin/logout', adminLogoutHandler],
  ['/api/admin/session', adminSessionHandler],
  ['/api/admin/submissions', adminSubmissionsHandler],
  ['/api/admin/config', adminConfigHandler],
  ['/api/admin/auto-acc', adminAutoAccHandler],
  ['/api/admin/console', adminConsoleHandler]
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2'
};

const PUBLIC_DIR = path.join(rootDir, 'public');

export function createAppServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const handler = ROUTES.get(url.pathname);
    if (handler) {
      try {
        await handler(req, res);
      } catch (err) {
        console.error('Unhandled API error:', err);
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: false, error: 'Internal server error' }));
        }
      }
      return;
    }

    const reqPath = url.pathname === '/' ? '/index.html' : url.pathname;
    const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(PUBLIC_DIR, safePath);
    if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    fs.createReadStream(filePath).pipe(res);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const server = createAppServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Imperial Hardcore local server running at http://127.0.0.1:${port}`);
  });
}
