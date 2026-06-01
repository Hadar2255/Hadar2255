import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getPlatformStatus, logPlatformBoot, getPublicUrl, getClientOrigin } from './platform.js';
import {
  createMeeting,
  listMeetings,
  getMeeting,
  saveMeetingEdits,
  getUploadDir,
  updateMeetingProcessing,
  setMeetingError,
} from './meetingDb.js';
import { processMeetingAudio } from './meetingAi.js';
import {
  isGoogleConfigured,
  getGoogleAuthUrl,
  handleGoogleCallback,
  getGoogleConnectionStatus,
  disconnectGoogle,
  createCalendarEvent,
} from './googleCalendar.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.SUMAI_PORT || 3001);
const HOST = process.env.SUMAI_HOST || '0.0.0.0';
const CLIENT_ORIGIN = getClientOrigin();

function corsOrigin(origin, callback) {
  if (!origin) return callback(null, true);
  const publicUrl = getPublicUrl();
  const allowed = [
    publicUrl,
    CLIENT_ORIGIN,
    process.env.SUMAI_CLIENT_ORIGIN,
  ].filter(Boolean);
  if (allowed.some((a) => origin === a || origin.startsWith(a.replace(/\/$/, '')))) {
    return callback(null, true);
  }
  if (
    origin.startsWith('http://localhost') ||
    origin.startsWith('http://127.0.0.1') ||
    /^https?:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin) ||
    /^https?:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origin) ||
    /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(origin)
  ) {
    return callback(null, true);
  }
  callback(null, true);
}

const app = express();
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json({ limit: '2mb' }));

const upload = multer({
  dest: getUploadDir(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype?.startsWith('audio/') || /\.(webm|mp3|wav|m4a|ogg|mp4)$/i.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error('רק קבצי שמע נתמכים'));
    }
  },
});

app.get('/api/health', (_req, res) => {
  const platform = getPlatformStatus();
  res.json({
    ok: platform.assemblyConfigured && platform.groqAnalysis,
    ai: platform.groqAnalysis,
    google: isGoogleConfigured(),
    diarization: platform.diarization,
    transcription: platform.transcription,
    features: {
      diarization: platform.diarization,
      verbatim: platform.verbatim,
      bilingual: true,
    },
    messageForUsers: platform.messageForUsers,
  });
});

app.get('/api/meetings', (_req, res) => {
  res.json({ meetings: listMeetings() });
});

app.get('/api/meetings/:id', (req, res) => {
  const meeting = getMeeting(req.params.id);
  if (!meeting) return res.status(404).json({ error: 'פגישה לא נמצאה' });
  res.json({ meeting });
});

app.post('/api/meetings', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'לא התקבל קובץ שמע' });
    }

    const ext = path.extname(req.file.originalname) || '.webm';
    const finalPath = path.join(getUploadDir(), `${req.file.filename}${ext}`);
    fs.renameSync(req.file.path, finalPath);

    const durationSeconds = req.body.durationSeconds
      ? Number(req.body.durationSeconds)
      : null;

    const languagePref = ['auto', 'he', 'en'].includes(req.body?.language)
      ? req.body.language
      : 'auto';

    const meeting = createMeeting({
      audioPath: finalPath,
      durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
      languagePref,
    });

    res.status(201).json({ meeting: getMeeting(meeting.id) });

    processMeetingAudio(
      meeting.id,
      finalPath,
      { updateMeetingProcessing, setMeetingError },
      languagePref
    ).catch((err) => console.error('background process:', err));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err?.message || 'שגיאה בהעלאה' });
  }
});

app.patch('/api/meetings/:id', (req, res) => {
  const existing = getMeeting(req.params.id);
  if (!existing) return res.status(404).json({ error: 'פגישה לא נמצאה' });

  const { title, executiveSummary, verbatimTranscript, tasks, calendarEvent } =
    req.body || {};
  const meeting = saveMeetingEdits(req.params.id, {
    title,
    executiveSummary,
    verbatimTranscript,
    tasks,
    calendarEvent,
  });
  res.json({ meeting });
});

app.get('/api/settings/google', (_req, res) => {
  res.json(getGoogleConnectionStatus());
});

app.get('/api/auth/google', (_req, res) => {
  const url = getGoogleAuthUrl();
  if (!url) {
    return res.status(503).json({
      error: 'הגדר GOOGLE_CLIENT_ID ו-GOOGLE_CLIENT_SECRET בקובץ .env',
    });
  }
  res.redirect(url);
});

app.get('/api/auth/google/callback', async (req, res) => {
  try {
    const code = req.query.code;
    if (!code) throw new Error('קוד OAuth חסר');
    await handleGoogleCallback(code);
    res.redirect(`${getClientOrigin()}?google=connected`);
  } catch (err) {
    res.redirect(`${getClientOrigin()}?google=error&message=${encodeURIComponent(err.message)}`);
  }
});

app.delete('/api/auth/google', (_req, res) => {
  disconnectGoogle();
  res.json({ ok: true });
});

app.post('/api/meetings/:id/calendar', async (req, res) => {
  try {
    const meeting = getMeeting(req.params.id);
    if (!meeting) return res.status(404).json({ error: 'פגישה לא נמצאה' });

    const cal = req.body?.calendarEvent || meeting.calendarEvent;
    const result = await createCalendarEvent({
      title: cal.title,
      datetime: cal.datetime,
      attendees: cal.attendees,
      description: meeting.executiveSummary,
    });

    if (req.body?.calendarEvent) {
      saveMeetingEdits(req.params.id, { calendarEvent: req.body.calendarEvent });
    }

    res.json({
      ok: true,
      message: 'הפגישה נקבעה בהצלחה ב-Google Calendar!',
      ...result,
    });
  } catch (err) {
    res.status(400).json({ error: err?.message || 'יצירת אירוע נכשלה' });
  }
});

const distPath = path.resolve(__dirname, '../../prototype/dist');
const distIndex = path.join(distPath, 'index.html');

if (fs.existsSync(distIndex)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(distIndex);
  });
} else {
  app.get('/', (_req, res) => {
    res.type('html').send(`<!DOCTYPE html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>SummAI</title></head><body style="font-family:system-ui;padding:2rem;text-align:center;color:#0F2042">
<h1>SummAI — ממשק לא נבנה עדיין</h1>
<p>הרץ מהתיקייה הראשית:</p>
<pre style="background:#f1f5f9;padding:1rem;border-radius:8px;display:inline-block;text-align:left">npm run app</pre>
<p style="margin-top:1rem">או לייצור בלבד: <code>npm run app:build</code> ואז <code>npm run app:server</code></p>
<p><a href="http://localhost:5173">פיתוח: localhost:5173</a></p>
</body></html>`);
  });
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err?.message || 'שגיאת שרת' });
});

app.listen(PORT, HOST, () => {
  logPlatformBoot();
  console.log(`📱 SummAI: http://localhost:${PORT}`);
  if (HOST === '0.0.0.0') {
    console.log(`   (נגיש ברשת המקומית על פורט ${PORT})`);
  }
  if (!fs.existsSync(distIndex)) {
    console.log(`   פיתוח: ${CLIENT_ORIGIN}\n`);
  } else {
    console.log(`   אפליקציה + API באותו כתובת\n`);
  }
});
