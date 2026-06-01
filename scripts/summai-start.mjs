#!/usr/bin/env node
/**
 * SummAI — מפעיל אפליקציה מלאה (שרת + ממשק)
 * שימוש: node scripts/summai-start.mjs [--dev]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const isDev = process.argv.includes('--dev');
const isWin = process.platform === 'win32';

function run(cmd, args, opts = {}) {
  return spawn(cmd, args, {
    stdio: 'inherit',
    shell: isWin,
    cwd: ROOT,
    env: { ...process.env, ...opts.env },
    ...opts,
  });
}

function getLanIps() {
  const ips = [];
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const iface of ifaces || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        ips.push(iface.address);
      }
    }
  }
  return ips;
}

function ensureEnv() {
  const envPath = path.join(ROOT, '.env');
  const examplePath = path.join(ROOT, '.env.example');
  if (!fs.existsSync(envPath) && fs.existsSync(examplePath)) {
    fs.copyFileSync(examplePath, envPath);
    console.log('📝 נוצר .env — הוסף מפתחות שרת (ASSEMBLYAI_API_KEY, GROQ_API_KEY)\n');
  }
}

function ensureDeps() {
  if (!fs.existsSync(path.join(ROOT, 'node_modules'))) {
    console.log('📦 מתקין תלויות שרת...\n');
    const r = run('npm', ['install'], { stdio: 'inherit' });
    return new Promise((resolve) => r.on('exit', resolve));
  }
  if (!fs.existsSync(path.join(ROOT, 'prototype/node_modules'))) {
    console.log('📦 מתקין תלויות ממשק...\n');
    const r = run('npm', ['install'], { cwd: path.join(ROOT, 'prototype') });
    return new Promise((resolve) => r.on('exit', resolve));
  }
  return Promise.resolve(0);
}

function buildClient() {
  return new Promise((resolve, reject) => {
    console.log('🔨 בונה ממשק SummAI...\n');
    const p = run('npm', ['run', 'build'], { cwd: path.join(ROOT, 'prototype') });
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error('build failed'))));
  });
}

function printUrls(port) {
  const ips = getLanIps();
  console.log('\n══════════════════════════════════════════');
  console.log('  SummAI — האפליקציה פעילה');
  console.log('══════════════════════════════════════════');
  console.log(`  💻 מחשב:     http://localhost:${port}`);
  if (ips.length) {
    console.log('  📱 טלפון (Wi‑Fi):');
    for (const ip of ips) {
      console.log(`              http://${ip}:${port}`);
    }
    console.log('\n  בטלפון: Safari/Chrome → הוסף למסך הבית');
  }
  console.log('══════════════════════════════════════════\n');
}

async function main() {
  process.chdir(ROOT);
  ensureEnv();
  await ensureDeps();

  const port = process.env.SUMAI_PORT || '3001';

  if (isDev) {
    console.log('🛠️  מצב פיתוח (Vite + API)\n');
    printUrls('5173');
    printUrls(port);
    const p = run('npx', [
      'concurrently',
      '-k',
      '-n',
      'api,ui',
      '-c',
      'blue,green',
      'node src/summai/server.js',
      'npm run dev --prefix prototype',
    ]);
    p.on('exit', (code) => process.exit(code ?? 0));
    return;
  }

  await buildClient();
  process.env.SUMAI_SERVE_UI = '1';
  process.env.SUMAI_HOST = '0.0.0.0';
  printUrls(port);
  const p = run('node', ['src/summai/server.js']);
  p.on('exit', (code) => process.exit(code ?? 0));
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
