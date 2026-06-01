import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

/** מפתחות פלטפורמה — מוגדרים פעם אחת על השרת, לא על הטלפון של כל משתמש */
const PLATFORM_SECRETS = path.join(ROOT, 'config', 'platform.secrets');

if (fs.existsSync(PLATFORM_SECRETS)) {
  dotenv.config({ path: PLATFORM_SECRETS });
}

export const TRANSCRIPTION_PROVIDER = (
  process.env.SUMAI_TRANSCRIPTION || 'assemblyai'
).toLowerCase();

export function getAssemblyApiKey() {
  return (
    process.env.ASSEMBLYAI_API_KEY ||
    process.env.SUMAI_PLATFORM_ASSEMBLYAI_KEY ||
    ''
  );
}

export function isAssemblyConfigured() {
  return Boolean(getAssemblyApiKey());
}

export function isGroqFallbackAllowed() {
  return process.env.SUMAI_ALLOW_GROQ_TRANSCRIPTION === '1';
}

export function getPlatformStatus() {
  const assembly = isAssemblyConfigured();
  return {
    transcription: assembly ? 'assemblyai' : 'unconfigured',
    diarization: assembly,
    verbatim: assembly,
    assemblyConfigured: assembly,
    groqAnalysis: Boolean(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY),
    messageForUsers: assembly
      ? 'תמלול מתקדם, זיהוי דוברים ותמלול מלא — פעיל'
      : 'שירות התמלול לא זמין כרגע',
  };
}

export function logPlatformBoot() {
  const s = getPlatformStatus();
  console.log('\n🏢 SummAI Platform (שרת מרכזי)');
  console.log(`   תמלול: ${s.assemblyConfigured ? 'AssemblyAI ✓' : '✗ חסר מפתח מנהל'}`);
  console.log(`   זיהוי דוברים: ${s.diarization ? '✓' : '✗'}`);
  console.log(`   ניתוח AI: ${s.groqAnalysis ? '✓' : '✗'}`);
  if (s.assemblyConfigured) {
    console.log('   📱 משתמשי טלפון: ללא הגדרות — מתחברים לשרת בלבד\n');
  } else {
    console.log(
      '   ⚠️  מנהל מערכת: הוסף ASSEMBLYAI_API_KEY ל-.env או config/platform.secrets\n'
    );
  }
}

export function assertTranscriptionReady() {
  if (TRANSCRIPTION_PROVIDER === 'assemblyai' && !isAssemblyConfigured()) {
    throw new Error(
      'שירות התמלול לא מוגדר בשרת. פנה למנהל המערכת.'
    );
  }
}

/** כתובת ציבורית לשיתוף (HTTPS) — חובה למיקרופון בטלפון מרחוק */
export function getPublicUrl() {
  const url = (process.env.SUMAI_PUBLIC_URL || '').replace(/\/$/, '');
  if (url) return url;
  const port = process.env.SUMAI_PORT || '3001';
  return `http://localhost:${port}`;
}

export function getClientOrigin() {
  return process.env.SUMAI_CLIENT_ORIGIN || getPublicUrl();
}
