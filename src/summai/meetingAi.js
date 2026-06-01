import OpenAI from 'openai';
import { transcribeMeetingAudio } from './transcription.js';

const PROVIDER = (process.env.AI_PROVIDER || (process.env.GROQ_API_KEY ? 'groq' : 'gemini')).toLowerCase();

const groqKey = process.env.GROQ_API_KEY;
const geminiKey = process.env.GEMINI_API_KEY;

let client;
let MODEL_NAME = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

if (PROVIDER === 'groq' && groqKey) {
  client = new OpenAI({ apiKey: groqKey, baseURL: 'https://api.groq.com/openai/v1' });
} else if (geminiKey) {
  client = new OpenAI({
    apiKey: geminiKey,
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
  });
  MODEL_NAME = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
}

function getAnalysisClient() {
  if (!client) {
    if (PROVIDER === 'groq' && !groqKey) throw new Error('GROQ_API_KEY נדרש לניתוח');
    if (PROVIDER !== 'groq' && !geminiKey) throw new Error('GEMINI_API_KEY נדרש לניתוח');
  }
  return client;
}

const ANALYSIS_SCHEMA = `החזר JSON בלבד (בלי markdown):
{
  "title": "כותרת קצרה (עברית)",
  "titleEn": "short English title",
  "executiveSummary": "סיכום מנהלים 3-6 משפטים בעברית",
  "executiveSummaryEn": "3-6 sentence executive summary in English",
  "speakerInsights": "משפט אחד-שניים: כמה דוברים פעילים ודפוס השיחה",
  "tasks": [
    { "text": "משימה בעברית", "textEn": "task in English or same", "assignee": "", "deadline": "YYYY-MM-DD או ריק", "done": false }
  ],
  "calendarEvent": {
    "title": "",
    "datetime": "YYYY-MM-DDTHH:mm או ריק",
    "attendees": ""
  }
}`;

function formatTranscriptForAnalysis(plainText, segments) {
  if (segments?.length > 1) {
    return segments.map((s) => `${s.speaker}: ${s.text}`).join('\n');
  }
  return plainText;
}

export async function analyzeTranscript({ plainText, segments, speakerCount, detectedLanguage }) {
  const transcriptBody = formatTranscriptForAnalysis(plainText, segments);
  const speakerNote =
    speakerCount > 0
      ? `זוהו ${speakerCount} דוברים שונים בתמלול (לפי diarization).`
      : '';

  const prompt = `אתה עוזר AI לסיכום פגישות עסקיות.
הפגישה יכולה להיות בעברית, באנגלית, או מעורבת (עברית + אנגלית).
שפה מזוהה: ${detectedLanguage || 'לא ידוע'}.
${speakerNote}

תמלול (שורות עם תווית דובר כשקיים):
---
${transcriptBody.slice(0, 120000)}
---

הנחיות:
- סיכום בעברית ב-executiveSummary ובאנגלית ב-executiveSummaryEn.
- כותרת בעברית ובאנגלית.
- משימות: text בעברית, textEn באנגלית (אם אין תרגום — החזר את אותו תוכן).
- אם הוזכרו שמות בדיבור — נסה לשייך לדובר ב-speakerInsights (בלי להמציא).
- אם אין פגישה עתידית — calendarEvent ריק.

${ANALYSIS_SCHEMA}`;

  const ai = getAnalysisClient();
  const completion = await ai.chat.completions.create({
    model: MODEL_NAME,
    messages: [
      {
        role: 'system',
        content:
          'You analyze business meetings. Output valid JSON only. Support Hebrew and English bilingual summaries.',
      },
      { role: 'user', content: prompt },
    ],
    temperature: 0.3,
    response_format: { type: 'json_object' },
  });

  const raw = completion.choices?.[0]?.message?.content?.trim() || '{}';
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    parsed = match ? JSON.parse(match[0]) : {};
  }

  return {
    title: parsed.title || 'פגישה מסוכמת',
    titleEn: parsed.titleEn || '',
    executiveSummary: parsed.executiveSummary || parsed.summary || '',
    executiveSummaryEn: parsed.executiveSummaryEn || '',
    speakerInsights: parsed.speakerInsights || '',
    tasks: Array.isArray(parsed.tasks)
      ? parsed.tasks.map((t) => ({
          text: t.text || '',
          textEn: t.textEn || t.text || '',
          assignee: t.assignee || '',
          deadline: normalizeDate(t.deadline),
          done: Boolean(t.done),
        }))
      : [],
    calendarEvent: {
      title: parsed.calendarEvent?.title || '',
      datetime: parsed.calendarEvent?.datetime || '',
      attendees: parsed.calendarEvent?.attendees || '',
    },
  };
}

function normalizeDate(d) {
  if (!d || typeof d !== 'string') return '';
  const m = d.match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
}

export async function processMeetingAudio(
  meetingId,
  audioPath,
  { updateMeetingProcessing, setMeetingError },
  languagePref = 'auto'
) {
  try {
    const tx = await transcribeMeetingAudio(audioPath, languagePref);
    if (!tx.verbatimText?.trim() && !tx.plainText?.trim()) {
      throw new Error('לא התקבל תמלול מהקובץ. נסה קובץ אחר או בדוק את המיקרופון.');
    }

    const analysis = await analyzeTranscript({
      plainText: tx.labeledText || tx.plainText,
      segments: tx.segments,
      speakerCount: tx.speakerCount,
      detectedLanguage: tx.detectedLanguage,
    });

    const summaryBlock = [
      analysis.executiveSummary,
      analysis.executiveSummaryEn ? `\n\n--- English ---\n${analysis.executiveSummaryEn}` : '',
      analysis.speakerInsights ? `\n\n--- דוברים ---\n${analysis.speakerInsights}` : '',
    ].join('');

    updateMeetingProcessing(meetingId, {
      title: analysis.title,
      titleEn: analysis.titleEn,
      transcript: tx.labeledText || tx.plainText,
      verbatimTranscript: tx.verbatimText || tx.plainText,
      transcriptSegments: tx.segments,
      speakerCount: tx.speakerCount,
      detectedLanguage: tx.detectedLanguage,
      transcriptionProvider: tx.provider,
      executiveSummary: summaryBlock.trim(),
      tasks: analysis.tasks,
      calendarEvent: analysis.calendarEvent,
    });
    return { ok: true };
  } catch (err) {
    console.error('processMeetingAudio:', err);
    setMeetingError(meetingId, err?.message || 'עיבוד נכשל');
    return { ok: false, error: err?.message };
  }
}
