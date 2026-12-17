import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const requiredFiles = [
  'public/index.html',
  'public/css/variables.css',
  'public/css/style.css',
  'public/css/components.css',
  'public/css/animations.css',
  'public/css/admin.css',
  'public/css/responsive.css',
  'public/js/main.js',
  'public/js/config.js',
  'public/js/utils.js',
  'public/js/services/api.js',
  'public/js/modules/navigation.js',
  'public/js/modules/server-status.js',
  'public/js/modules/animations.js',
  'public/js/modules/registration.js',
  'public/js/modules/member-card.js',
  'public/js/modules/rules.js',
  'public/js/modules/faq.js',
  'public/js/modules/status.js',
  'public/js/modules/admin.js',
  'public/assets/logos/imperial-hardcore-logo.jpg',
  'vercel.json',
  'package.json',
  '.env.example',
  'db/schema.sql',
  'api/_lib/auth.js',
  'api/_lib/db.js',
  'api/_lib/discord.js',
  'api/_lib/minecraft.js',
  'api/_lib/whitelist.js',
  'api/register.js',
  'api/status.js',
  'api/server-status.js',
  'api/config.js',
  'api/admin/login.js',
  'api/admin/logout.js',
  'api/admin/session.js',
  'api/admin/submissions.js',
  'api/admin/config.js',
  'api/admin/auto-acc.js'
];

for (const rel of requiredFiles) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing required file: ${rel}`);
  }
}

// 1. Validate JS ES Module syntax for all frontend & backend JS files
const jsFiles = requiredFiles.filter((f) => f.endsWith('.js'));
for (const rel of jsFiles) {
  execFileSync(process.execPath, ['--check', path.join(root, rel)], { stdio: 'inherit' });
}

// 2. Validate JSON configs
JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));

// 3. Validate public/index.html modular links & zero Netlify/secret leaks
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const requiredRefs = [
  '/css/variables.css',
  '/css/style.css',
  '/css/components.css',
  '/css/animations.css',
  '/css/admin.css',
  '/css/responsive.css',
  '/js/main.js',
  '/assets/logos/imperial-hardcore-logo.jpg'
];
for (const ref of requiredRefs) {
  if (!html.includes(ref)) {
    throw new Error(`Missing modular asset reference in public/index.html: ${ref}`);
  }
}

const forbidden = [
  'api.netlify.com',
  'app.netlify.com',
  'data-netlify',
  'form-name',
  'bot-field',
  '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
  '<style>',
  '<script>'
];
for (const token of forbidden) {
  if (html.includes(token)) {
    throw new Error(`Forbidden reference or inline block still present in public/index.html: ${token}`);
  }
}

console.log('Build & modular verification succeeded: all CSS, ES Modules, assets, and API routes are valid.');
