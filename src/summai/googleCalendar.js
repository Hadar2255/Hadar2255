import { google } from 'googleapis';
import { getSetting, setSetting, deleteSetting } from './meetingDb.js';
import { getPublicUrl } from './platform.js';

const SETTINGS_KEY = 'google_oauth';

function getOAuthClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI ||
    `${getPublicUrl()}/api/auth/google/callback`;

  if (!clientId || !clientSecret) {
    return null;
  }

  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export function isGoogleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function getGoogleAuthUrl() {
  const oauth2 = getOAuthClient();
  if (!oauth2) return null;
  const scopes = [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/userinfo.email',
  ];
  return oauth2.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: scopes,
  });
}

export async function handleGoogleCallback(code) {
  const oauth2 = getOAuthClient();
  if (!oauth2) throw new Error('Google OAuth לא מוגדר');
  const { tokens } = await oauth2.getToken(code);
  setSetting(SETTINGS_KEY, tokens);
  return tokens;
}

export function getGoogleConnectionStatus() {
  const tokens = getSetting(SETTINGS_KEY);
  return {
    configured: isGoogleConfigured(),
    connected: Boolean(tokens?.refresh_token || tokens?.access_token),
    email: tokens?.email || null,
  };
}

export function disconnectGoogle() {
  deleteSetting(SETTINGS_KEY);
}

function getAuthedCalendar() {
  const oauth2 = getOAuthClient();
  if (!oauth2) throw new Error('הגדר GOOGLE_CLIENT_ID ו-GOOGLE_CLIENT_SECRET ב-.env');
  const tokens = getSetting(SETTINGS_KEY);
  if (!tokens) throw new Error('לא מחובר ל-Google. התחבר מהגדרות.');
  oauth2.setCredentials(tokens);
  oauth2.on('tokens', (fresh) => {
    setSetting(SETTINGS_KEY, { ...tokens, ...fresh });
  });
  return google.calendar({ version: 'v3', auth: oauth2 });
}

export async function createCalendarEvent({ title, datetime, attendees, description }) {
  const calendar = getAuthedCalendar();
  const start = new Date(datetime);
  if (Number.isNaN(start.getTime())) {
    throw new Error('תאריך/שעה לא תקינים');
  }
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  const attendeeList = (attendees || '')
    .split(/[,،]/)
    .map((e) => e.trim())
    .filter((e) => e.includes('@'))
    .map((email) => ({ email }));

  const event = {
    summary: title || 'פגישה מ-SummAI',
    description: description || 'נוצר מ-SummAI Meeting Assistant',
    start: { dateTime: start.toISOString(), timeZone: 'Asia/Jerusalem' },
    end: { dateTime: end.toISOString(), timeZone: 'Asia/Jerusalem' },
    attendees: attendeeList.length ? attendeeList : undefined,
  };

  const res = await calendar.events.insert({
    calendarId: 'primary',
    requestBody: event,
  });

  return { eventId: res.data.id, htmlLink: res.data.htmlLink };
}
