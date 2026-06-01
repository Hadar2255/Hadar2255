import sqliteWasm from 'node-sqlite3-wasm';
const { Database } = sqliteWasm;
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { encrypt, decrypt } from '../crypto.js';

const DB_PATH = process.env.SUMAI_DB_PATH || './data/summai.db';
const UPLOAD_DIR = process.env.SUMAI_UPLOAD_DIR || './data/summai-uploads';

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS meetings (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT 'פגישה חדשה',
    status TEXT NOT NULL DEFAULT 'processing',
    audio_path TEXT,
    transcript TEXT,
    executive_summary TEXT,
    duration_seconds INTEGER,
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS meeting_tasks (
    id TEXT PRIMARY KEY,
    meeting_id TEXT NOT NULL,
    text TEXT NOT NULL DEFAULT '',
    assignee TEXT NOT NULL DEFAULT '',
    deadline TEXT NOT NULL DEFAULT '',
    done INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS meeting_calendar (
    meeting_id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    datetime TEXT NOT NULL DEFAULT '',
    attendees TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

migrateMeetingColumns();

function migrateMeetingColumns() {
  const cols = all(`PRAGMA table_info(meetings)`).map((c) => c.name);
  const add = (name, ddl) => {
    if (!cols.includes(name)) run(ddl);
  };
  add('speaker_count', `ALTER TABLE meetings ADD COLUMN speaker_count INTEGER`);
  add('transcript_segments', `ALTER TABLE meetings ADD COLUMN transcript_segments TEXT`);
  add('detected_language', `ALTER TABLE meetings ADD COLUMN detected_language TEXT`);
  add('language_pref', `ALTER TABLE meetings ADD COLUMN language_pref TEXT DEFAULT 'auto'`);
  add('transcription_provider', `ALTER TABLE meetings ADD COLUMN transcription_provider TEXT`);
  add('title_en', `ALTER TABLE meetings ADD COLUMN title_en TEXT`);
  add('verbatim_transcript', `ALTER TABLE meetings ADD COLUMN verbatim_transcript TEXT`);
}

function run(sql, params = []) {
  let stmt;
  try {
    stmt = db.prepare(sql);
    return stmt.run(params);
  } finally {
    try {
      stmt?.finalize?.();
    } catch {}
  }
}

function all(sql, params = []) {
  let stmt;
  try {
    stmt = db.prepare(sql);
    return stmt.all(params) || [];
  } finally {
    try {
      stmt?.finalize?.();
    } catch {}
  }
}

function get(sql, params = []) {
  return all(sql, params)[0] || null;
}

function enc(value) {
  if (value == null || value === '') return value;
  return encrypt(String(value));
}

function dec(value) {
  if (value == null || value === '') return value;
  return decrypt(value);
}

export function getUploadDir() {
  return UPLOAD_DIR;
}

export function createMeeting({ audioPath, durationSeconds, languagePref = 'auto' } = {}) {
  const id = randomUUID();
  run(
    `INSERT INTO meetings (id, title, status, audio_path, duration_seconds, language_pref)
     VALUES (?, ?, 'processing', ?, ?, ?)`,
    [id, 'פגישה חדשה', audioPath || null, durationSeconds ?? null, languagePref]
  );
  return getMeeting(id);
}

export function listMeetings() {
  const rows = all(
    `SELECT id, title, status, duration_seconds, speaker_count, created_at, updated_at
     FROM meetings ORDER BY datetime(created_at) DESC LIMIT 50`
  );
  return rows.map(formatMeetingListItem);
}

function formatMeetingListItem(row) {
  const created = new Date(row.created_at + 'Z');
  const dateLabel = Number.isNaN(created.getTime())
    ? row.created_at
    : created.toLocaleDateString('he-IL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jerusalem',
      });
  const mins = row.duration_seconds
    ? Math.max(1, Math.round(row.duration_seconds / 60))
    : null;
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    date: dateLabel,
    duration: mins ? `${mins} דק׳` : '—',
    statusLabel: row.status === 'processed' ? 'מעובד' : row.status === 'error' ? 'שגיאה' : 'מעבד...',
    speakerCount: row.speaker_count ?? 0,
  };
}

export function getMeeting(id) {
  const row = get(`SELECT * FROM meetings WHERE id = ?`, [id]);
  if (!row) return null;

  const tasks = all(
    `SELECT * FROM meeting_tasks WHERE meeting_id = ? ORDER BY sort_order, rowid`,
    [id]
  ).map((t) => ({
    id: t.id,
    text: dec(t.text) || '',
    assignee: dec(t.assignee) || '',
    deadline: t.deadline || '',
    done: Boolean(t.done),
  }));

  const cal = get(`SELECT * FROM meeting_calendar WHERE meeting_id = ?`, [id]);

  let transcriptSegments = [];
  try {
    const rawSeg = dec(row.transcript_segments);
    if (rawSeg) transcriptSegments = JSON.parse(rawSeg);
  } catch {}

  return {
    id: row.id,
    title: row.title,
    titleEn: row.title_en || '',
    status: row.status,
    date: formatMeetingListItem(row).date,
    duration: formatMeetingListItem(row).duration,
    statusLabel: formatMeetingListItem(row).statusLabel,
    speakerCount: row.speaker_count ?? 0,
    detectedLanguage: row.detected_language || 'auto',
    languagePref: row.language_pref || 'auto',
    transcriptionProvider: row.transcription_provider || '',
    transcript: dec(row.transcript) || '',
    verbatimTranscript:
      dec(row.verbatim_transcript) || dec(row.transcript) || '',
    transcriptSegments,
    executiveSummary: dec(row.executive_summary) || '',
    tasks,
    calendarEvent: cal
      ? {
          title: dec(cal.title) || '',
          datetime: cal.datetime || '',
          attendees: dec(cal.attendees) || '',
        }
      : { title: '', datetime: '', attendees: '' },
    errorMessage: row.error_message || null,
  };
}

export function updateMeetingProcessing(id, payload) {
  const {
    title,
    titleEn,
    transcript,
    verbatimTranscript,
    transcriptSegments,
    speakerCount,
    detectedLanguage,
    transcriptionProvider,
    executiveSummary,
    tasks,
    calendarEvent,
  } = payload;

  run(
    `UPDATE meetings SET
      title = COALESCE(?, title),
      title_en = COALESCE(?, title_en),
      transcript = ?,
      verbatim_transcript = ?,
      transcript_segments = ?,
      speaker_count = ?,
      detected_language = ?,
      transcription_provider = ?,
      executive_summary = ?,
      status = 'processed',
      error_message = NULL,
      updated_at = datetime('now')
     WHERE id = ?`,
    [
      title || null,
      titleEn || null,
      enc(transcript || ''),
      enc(verbatimTranscript ?? transcript ?? ''),
      enc(transcriptSegments?.length ? JSON.stringify(transcriptSegments) : ''),
      speakerCount ?? null,
      detectedLanguage || null,
      transcriptionProvider || null,
      enc(executiveSummary || ''),
      id,
    ]
  );

  run(`DELETE FROM meeting_tasks WHERE meeting_id = ?`, [id]);
  (tasks || []).forEach((task, i) => {
    const taskId = task.id || randomUUID();
    run(
      `INSERT INTO meeting_tasks (id, meeting_id, text, assignee, deadline, done, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        taskId,
        id,
        enc(task.text || ''),
        enc(task.assignee || ''),
        task.deadline || '',
        task.done ? 1 : 0,
        i,
      ]
    );
  });

  if (calendarEvent) {
    run(
      `INSERT INTO meeting_calendar (meeting_id, title, datetime, attendees)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(meeting_id) DO UPDATE SET
         title = excluded.title,
         datetime = excluded.datetime,
         attendees = excluded.attendees`,
      [
        id,
        enc(calendarEvent.title || ''),
        calendarEvent.datetime || '',
        enc(calendarEvent.attendees || ''),
      ]
    );
  }
}

export function setMeetingError(id, message) {
  run(
    `UPDATE meetings SET status = 'error', error_message = ?, updated_at = datetime('now') WHERE id = ?`,
    [message, id]
  );
}

export function saveMeetingEdits(id, { title, executiveSummary, verbatimTranscript, tasks, calendarEvent }) {
  if (title != null) {
    run(`UPDATE meetings SET title = ?, updated_at = datetime('now') WHERE id = ?`, [title, id]);
  }
  if (executiveSummary != null) {
    run(
      `UPDATE meetings SET executive_summary = ?, updated_at = datetime('now') WHERE id = ?`,
      [enc(executiveSummary), id]
    );
  }
  if (verbatimTranscript != null) {
    run(
      `UPDATE meetings SET verbatim_transcript = ?, updated_at = datetime('now') WHERE id = ?`,
      [enc(verbatimTranscript), id]
    );
  }
  if (tasks) {
    run(`DELETE FROM meeting_tasks WHERE meeting_id = ?`, [id]);
    tasks.forEach((task, i) => {
      run(
        `INSERT INTO meeting_tasks (id, meeting_id, text, assignee, deadline, done, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          task.id || randomUUID(),
          id,
          enc(task.text || ''),
          enc(task.assignee || ''),
          task.deadline || '',
          task.done ? 1 : 0,
          i,
        ]
      );
    });
  }
  if (calendarEvent) {
    run(
      `INSERT INTO meeting_calendar (meeting_id, title, datetime, attendees)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(meeting_id) DO UPDATE SET
         title = excluded.title,
         datetime = excluded.datetime,
         attendees = excluded.attendees`,
      [
        id,
        enc(calendarEvent.title || ''),
        calendarEvent.datetime || '',
        enc(calendarEvent.attendees || ''),
      ]
    );
  }
  run(`UPDATE meetings SET updated_at = datetime('now') WHERE id = ?`, [id]);
  return getMeeting(id);
}

export function getSetting(key) {
  const row = get(`SELECT value FROM app_settings WHERE key = ?`, [key]);
  if (!row) return null;
  try {
    return JSON.parse(dec(row.value));
  } catch {
    return null;
  }
}

export function setSetting(key, obj) {
  run(
    `INSERT INTO app_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, enc(JSON.stringify(obj))]
  );
}

export function deleteSetting(key) {
  run(`DELETE FROM app_settings WHERE key = ?`, [key]);
}
