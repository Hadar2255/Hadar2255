#!/usr/bin/env node
/**
 * שיתוף SummAI באינטרנט (HTTPS) — שלח קישור למישהו אחר.
 * דורש: SummAI רץ על localhost:3001 + cloudflared מותקן.
 *
 * התקנת cloudflared (פעם אחת):
 *   winget install Cloudflare.cloudflared
 */
import { spawn } from 'node:child_process';
import http from 'node:http';

const PORT = process.env.SUMAI_PORT || 3001;
const LOCAL = `http://127.0.0.1:${PORT}`;

function checkServer() {
  return new Promise((resolve) => {
    const req = http.get(`${LOCAL}/api/health`, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(3000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function findCloudflared() {
  return new Promise((resolve) => {
    const p = spawn('cloudflared', ['--version'], { shell: true, stdio: 'ignore' });
    p.on('error', () => resolve(false));
    p.on('exit', (code) => resolve(code === 0));
  });
}

async function main() {
  console.log('\n🌐 SummAI — שיתוף באינטרנט\n');

  if (!(await checkServer())) {
    console.log('❌ SummAI לא רץ.');
    console.log('   הרץ קודם: SummAI.bat  (או npm run summai)');
    console.log('   ואז הרץ שוב: npm run summai:share\n');
    process.exit(1);
  }

  if (!(await findCloudflared())) {
    console.log('❌ cloudflared לא מותקן.');
    console.log('   Windows:  winget install Cloudflare.cloudflared');
    console.log('   אחרי התקנה — סגור ופתח טרמינל מחדש.\n');
    console.log('   חלופה: שלח קישור Wi‑Fi מהטרמinal של npm run summai');
    console.log('   (עובד רק באותה רשת, בלי HTTPS)\n');
    process.exit(1);
  }

  console.log('⏳ יוצר קישור HTTPS זמני (Cloudflare Tunnel)...\n');

  const tunnel = spawn(
    'cloudflared',
    ['tunnel', '--url', LOCAL, '--no-autoupdate'],
    { shell: true, stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let urlPrinted = false;

  const onData = (chunk) => {
    const text = chunk.toString();
    const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (match && !urlPrinted) {
      urlPrinted = true;
      const url = match[0];
      console.log('══════════════════════════════════════════');
      console.log('  ✅ שלח את הקישור הזה למשתמש:');
      console.log(`\n     ${url}\n`);
      console.log('  📱 בטלפון: פתח → הוסף למסך הבית');
      console.log('  ⚠️  הקישור זמני — נסגר כשתעצור (Ctrl+C)');
      console.log('══════════════════════════════════════════\n');
    }
    process.stdout.write(text);
  };

  tunnel.stdout.on('data', onData);
  tunnel.stderr.on('data', onData);

  tunnel.on('exit', (code) => process.exit(code ?? 0));
  process.on('SIGINT', () => {
    tunnel.kill();
    process.exit(0);
  });
}

main();
