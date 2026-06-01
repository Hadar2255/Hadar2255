const API_BASE = import.meta.env.VITE_API_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `שגיאה ${res.status}`);
  }
  return data;
}

export async function checkHealth() {
  return request('/api/health');
}

export async function fetchMeetings() {
  const data = await request('/api/meetings');
  return data.meetings || [];
}

export async function fetchMeeting(id) {
  const data = await request(`/api/meetings/${id}`);
  return data.meeting;
}

export async function uploadMeetingAudio(file, durationSeconds, language = 'auto') {
  const form = new FormData();
  form.append('audio', file, file.name || 'recording.webm');
  form.append('language', language);
  if (durationSeconds != null) {
    form.append('durationSeconds', String(durationSeconds));
  }
  const data = await request('/api/meetings', { method: 'POST', body: form });
  return data.meeting;
}

export async function saveMeeting(id, payload) {
  const data = await request(`/api/meetings/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return data.meeting;
}

export async function getGoogleStatus() {
  return request('/api/settings/google');
}

export function connectGoogle() {
  window.location.href = `${API_BASE}/api/auth/google`;
}

export async function disconnectGoogle() {
  return request('/api/auth/google', { method: 'DELETE' });
}

export async function syncToGoogleCalendar(meetingId, calendarEvent) {
  return request(`/api/meetings/${meetingId}/calendar`, {
    method: 'POST',
    body: JSON.stringify({ calendarEvent }),
  });
}

export function pollMeetingUntilDone(id, { intervalMs = 2000, maxAttempts = 90 } = {}) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const tick = async () => {
      try {
        const meeting = await fetchMeeting(id);
        if (meeting.status === 'processed') {
          resolve(meeting);
          return;
        }
        if (meeting.status === 'error') {
          reject(new Error(meeting.errorMessage || 'עיבוד נכשל'));
          return;
        }
        attempts += 1;
        if (attempts >= maxAttempts) {
          reject(new Error('העיבוד לוקח יותר מדי זמן. נסה שוב מאוחר יותר.'));
          return;
        }
        setTimeout(tick, intervalMs);
      } catch (err) {
        reject(err);
      }
    };
    tick();
  });
}
