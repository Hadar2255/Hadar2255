import fs from 'node:fs';
import path from 'node:path';
import OpenAI, { toFile } from 'openai';
import {
  getAssemblyApiKey,
  isAssemblyConfigured,
  isGroqFallbackAllowed,
  TRANSCRIPTION_PROVIDER,
  assertTranscriptionReady,
} from './platform.js';

const groqKey = process.env.GROQ_API_KEY;
const WHISPER_MODEL = process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3';

let whisperClient;
if (groqKey) {
  whisperClient = new OpenAI({ apiKey: groqKey, baseURL: 'https://api.groq.com/openai/v1' });
}

/** @typedef {{ speaker: string, text: string, startMs?: number, endMs?: number }} TranscriptSegment */

/**
 * @returns {Promise<{ verbatimText: string, labeledText: string, plainText: string, segments: TranscriptSegment[], speakerCount: number, detectedLanguage: string, provider: string }>}
 */
export async function transcribeMeetingAudio(filePath, languagePref = 'auto') {
  assertTranscriptionReady();

  const useAssembly =
    TRANSCRIPTION_PROVIDER === 'assemblyai' && isAssemblyConfigured();

  if (useAssembly) {
    try {
      return await transcribeWithAssemblyAI(filePath, languagePref);
    } catch (err) {
      if (!isGroqFallbackAllowed()) {
        throw new Error(`תמלול AssemblyAI נכשל: ${err?.message || 'שגיאה לא ידועה'}`);
      }
      console.warn('AssemblyAI failed, admin enabled Groq fallback:', err?.message);
    }
  }

  if (isGroqFallbackAllowed() && whisperClient) {
    return transcribeWithGroq(filePath, languagePref);
  }

  throw new Error('שירות התמלול לא זמין. פנה למנהל המערכת.');
}

async function transcribeWithAssemblyAI(filePath, languagePref) {
  const apiKey = getAssemblyApiKey();
  const buffer = fs.readFileSync(filePath);

  const uploadRes = await fetch('https://api.assemblyai.com/v2/upload', {
    method: 'POST',
    headers: { authorization: apiKey },
    body: buffer,
  });
  if (!uploadRes.ok) {
    throw new Error(`AssemblyAI upload failed: ${uploadRes.status}`);
  }
  const { upload_url: uploadUrl } = await uploadRes.json();

  const body = {
    audio_url: uploadUrl,
    speaker_labels: true,
    punctuate: true,
    format_text: true,
  };

  if (languagePref === 'he') body.language_code = 'he';
  else if (languagePref === 'en') body.language_code = 'en';
  else body.language_detection = true;

  const expected = process.env.SUMAI_SPEAKERS_EXPECTED;
  if (expected && Number(expected) > 0) {
    body.speakers_expected = Number(expected);
  }

  const createRes = await fetch('https://api.assemblyai.com/v2/transcript', {
    method: 'POST',
    headers: {
      authorization: apiKey,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`AssemblyAI transcript create failed: ${errText.slice(0, 200)}`);
  }
  const { id: transcriptId } = await createRes.json();

  const result = await pollAssemblyTranscript(transcriptId, apiKey);
  const utterances = result.utterances || [];

  const segments = utterances
    .map((u) => ({
      speaker: formatSpeakerLabel(u.speaker),
      text: (u.text || '').trim(),
      startMs: u.start,
      endMs: u.end,
    }))
    .filter((s) => s.text);

  const speakers = new Set(segments.map((s) => s.speaker));
  const verbatimText = buildVerbatimFromAssembly(result);
  const labeledText = segments.length
    ? segments.map((s) => `${s.speaker}: ${s.text}`).join('\n')
    : verbatimText;

  return packResult({
    verbatimText,
    labeledText,
    segments,
    speakerCount: speakers.size || 0,
    detectedLanguage: result.language_code || languagePref || 'auto',
    provider: 'assemblyai',
  });
}

function buildVerbatimFromAssembly(result) {
  if (result.words?.length) {
    return result.words
      .map((w) => (w.text || '').trim())
      .filter(Boolean)
      .join(' ');
  }
  return (result.text || '').trim();
}

async function pollAssemblyTranscript(transcriptId, apiKey) {
  const maxAttempts = 120;
  for (let i = 0; i < maxAttempts; i++) {
    const res = await fetch(`https://api.assemblyai.com/v2/transcript/${transcriptId}`, {
      headers: { authorization: apiKey },
    });
    const data = await res.json();
    if (data.status === 'completed') return data;
    if (data.status === 'error') {
      throw new Error(data.error || 'AssemblyAI transcription error');
    }
    await sleep(3000);
  }
  throw new Error('תמלול AssemblyAI לקח יותר מדי זמן');
}

function formatSpeakerLabel(raw) {
  if (raw == null) return 'דובר';
  const n = Number(raw);
  if (!Number.isNaN(n)) return `דובר ${n + 1}`;
  return String(raw);
}

async function transcribeWithGroq(filePath, languagePref) {
  if (!whisperClient) {
    throw new Error('גיבוי Groq לא זמין בשרת');
  }

  const audioFile = await toFile(
    fs.createReadStream(filePath),
    path.basename(filePath) || 'audio.webm'
  );

  const opts = {
    file: audioFile,
    model: WHISPER_MODEL,
    response_format: 'verbose_json',
  };
  if (languagePref === 'he') opts.language = 'he';
  else if (languagePref === 'en') opts.language = 'en';

  const transcription = await whisperClient.audio.transcriptions.create(opts);
  const text = transcription?.text || '';
  const lang = transcription?.language || languagePref || 'auto';

  return packResult({
    verbatimText: text,
    labeledText: text,
    segments: text ? [{ speaker: 'דובר 1', text }] : [],
    speakerCount: 1,
    detectedLanguage: lang,
    provider: 'groq-fallback',
  });
}

function packResult({ verbatimText, labeledText, segments, speakerCount, detectedLanguage, provider }) {
  const verbatim = verbatimText || labeledText || '';
  const labeled = labeledText || verbatim;
  return {
    verbatimText: verbatim,
    labeledText: labeled,
    plainText: labeled,
    segments: segments || [],
    speakerCount: speakerCount || 0,
    detectedLanguage: detectedLanguage || 'auto',
    provider,
  };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function isDiarizationAvailable() {
  return isAssemblyConfigured();
}
