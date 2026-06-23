'use strict';

/* ============================================================
 * heuristics.js — Turn structured PDF page text into draft cards.
 * Pure logic: input is the structured output of pdf-import.js
 * (pages -> lines -> { text, fontSize, x }); output is an array of
 * draft card objects. No pdf.js / DOM dependency here, so it is
 * testable on plain data.
 *
 * Draft shape:
 *   { type: 'basic', front, back, source }
 *   { type: 'cloze', front (with {{cN::..}}), back, source }
 * `source` tags which rule produced it, for the review screen.
 * ========================================================== */

const MAX_CLOZE_CARDS = 60;
const HEADING_RATIO = 1.15; // font size multiple over body to count as heading
const BULLET_RE = /^\s*([•◦‣▪·*\-–]|\d+[.)])\s+(.*)$/u;
// term : definition  /  term - definition  (unicode letters incl. Hebrew)
const TERM_DEF_RE = /^([\p{L}\p{N} '"()\-]{2,60})\s*[:–—]\s+(.{8,500})$/u;
const TERM_DEF_DASH_RE = /^([\p{L}\p{N} '"()]{2,60})\s+[-]\s+(.{8,500})$/u;

const STOPWORDS = new Set([
  // English
  'the', 'a', 'an', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for',
  'with', 'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'this', 'that', 'these', 'those', 'it', 'its', 'which', 'who', 'whom', 'whose',
  'has', 'have', 'had', 'do', 'does', 'did', 'will', 'would', 'can', 'could',
  'should', 'may', 'might', 'must', 'not', 'no', 'so', 'than', 'then', 'such',
  'into', 'over', 'under', 'about', 'between', 'also', 'each', 'when', 'where',
  'how', 'why', 'what', 'all', 'any', 'some', 'more', 'most', 'other', 'they',
  'their', 'them', 'we', 'our', 'you', 'your', 'he', 'she', 'his', 'her',
  // Hebrew common particles / function words
  'של', 'את', 'על', 'אל', 'עם', 'כי', 'או', 'אם', 'גם', 'כל', 'זה', 'זאת',
  'הוא', 'היא', 'הם', 'הן', 'אני', 'אתה', 'אנחנו', 'יש', 'אין', 'לא', 'כן',
  'אבל', 'אשר', 'מה', 'מי', 'איך', 'כמו', 'בין', 'אחר', 'יותר', 'רק', 'כדי',
  'בכל', 'אך', 'הזה', 'הזאת', 'שלא', 'וכן', 'אותו', 'בו', 'בה',
]);

/* ---- Public entry point ---- */
function generateDrafts(pages) {
  const bodySize = _estimateBodyFontSize(pages);
  const drafts = [];
  const usedForCloze = []; // leftover paragraph text for cloze fallback
  const wordFreq = _documentWordFrequency(pages);

  for (const page of pages) {
    const lines = page.lines;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const text = line.text.trim();
      if (!text) continue;

      // 1) Term : Definition / Term - Definition
      const td = text.match(TERM_DEF_RE) || text.match(TERM_DEF_DASH_RE);
      if (td && !_looksLikeSentence(td[1])) {
        drafts.push({
          type: 'basic',
          front: td[1].trim(),
          back: td[2].trim(),
          source: 'term',
        });
        continue;
      }

      // 2) Bullet list grouped under the preceding non-bullet line.
      if (BULLET_RE.test(text) && i > 0) {
        const group = [];
        let j = i;
        while (j < lines.length && BULLET_RE.test(lines[j].text.trim())) {
          group.push(lines[j].text.trim().match(BULLET_RE)[2]);
          j++;
        }
        const parent = _findParent(lines, i);
        if (parent && group.length) {
          drafts.push({
            type: 'basic',
            front: parent,
            back: group.map((g) => '• ' + g).join('\n'),
            source: 'bullet',
          });
          i = j - 1;
          continue;
        }
      }

      // 3) Heading followed by body paragraph.
      if (line.fontSize >= bodySize * HEADING_RATIO && _looksLikeHeading(text)) {
        const para = _collectParagraph(lines, i + 1, bodySize);
        if (para.text.length > 0) {
          if (para.text.length <= 280) {
            drafts.push({ type: 'basic', front: text, back: para.text, source: 'heading' });
          } else {
            // Long body -> defer to cloze generation.
            usedForCloze.push(para.text);
            drafts.push({
              type: 'basic',
              front: text,
              back: para.text.slice(0, 240) + '…',
              source: 'heading',
            });
          }
          i = para.endIndex;
          continue;
        }
      }

      // 4) Plain body text -> cloze fallback candidate.
      if (line.fontSize <= bodySize * 1.05 && text.length >= 40) {
        usedForCloze.push(text);
      }
    }
  }

  // Cloze generation from collected body text.
  const clozeDrafts = _generateClozeDrafts(usedForCloze, wordFreq);
  for (const cd of clozeDrafts) {
    if (drafts.filter((d) => d.type === 'cloze').length >= MAX_CLOZE_CARDS) break;
    drafts.push(cd);
  }

  return _dedupe(drafts);
}

/* ---- Heading / paragraph helpers ---- */
function _collectParagraph(lines, start, bodySize) {
  const parts = [];
  let i = start;
  for (; i < lines.length; i++) {
    const l = lines[i];
    const t = l.text.trim();
    if (!t) break;
    if (l.fontSize >= bodySize * HEADING_RATIO) break; // next heading
    if (BULLET_RE.test(t)) break;
    // A term:definition line is a card in its own right — don't absorb it.
    if (i > start && (TERM_DEF_RE.test(t) || TERM_DEF_DASH_RE.test(t))) break;
    parts.push(t);
    if (parts.join(' ').length > 600) break;
  }
  return { text: parts.join(' ').trim(), endIndex: Math.max(start, i - 1) };
}

function _findParent(lines, bulletStart) {
  for (let k = bulletStart - 1; k >= 0 && k >= bulletStart - 3; k--) {
    const t = lines[k].text.trim();
    if (t && !BULLET_RE.test(t)) return t.replace(/[:：]\s*$/, '');
  }
  return null;
}

function _looksLikeHeading(text) {
  if (text.length > 90) return false;
  if (/[.!?]$/.test(text)) return false; // sentences usually aren't headings
  return text.split(/\s+/).length <= 12;
}

function _looksLikeSentence(text) {
  return text.split(/\s+/).length > 10;
}

/* ---- Font-size estimation ---- */
function _estimateBodyFontSize(pages) {
  const counts = new Map();
  for (const page of pages) {
    for (const line of page.lines) {
      const sz = Math.round(line.fontSize);
      counts.set(sz, (counts.get(sz) || 0) + 1);
    }
  }
  let best = 12;
  let bestCount = -1;
  for (const [sz, n] of counts) {
    if (n > bestCount) { best = sz; bestCount = n; }
  }
  return best;
}

/* ---- Cloze generation ---- */
function _documentWordFrequency(pages) {
  const freq = new Map();
  for (const page of pages) {
    for (const line of page.lines) {
      for (const w of _words(line.text)) {
        const key = w.toLowerCase();
        freq.set(key, (freq.get(key) || 0) + 1);
      }
    }
  }
  return freq;
}

function _generateClozeDrafts(paragraphs, wordFreq) {
  const out = [];
  const seen = new Set();
  const totalDocs = paragraphs.length || 1;
  for (const para of paragraphs) {
    const sentences = _splitSentences(para);
    for (const sentence of sentences) {
      const len = sentence.length;
      if (len < 40 || len > 220) continue;
      const key = sentence.slice(0, 60);
      if (seen.has(key)) continue;
      const pick = _pickClozeWord(sentence, wordFreq, totalDocs);
      if (!pick) continue;
      seen.add(key);
      const front = _wrapCloze(sentence, pick.word, pick.index);
      if (front) {
        out.push({ type: 'cloze', front: front, back: '', source: 'cloze' });
      }
    }
  }
  return out;
}

function _pickClozeWord(sentence, wordFreq, totalDocs) {
  const words = _wordsWithIndex(sentence);
  let best = null;
  let bestScore = 0;
  for (const item of words) {
    const lw = item.word.toLowerCase();
    if (STOPWORDS.has(lw)) continue;
    if (item.word.length < 4 && !/\d/.test(item.word)) continue;

    let score = 0;
    score += Math.min(item.word.length, 14) * 0.5; // longer = more salient
    if (/^[A-Z֐-׿]/.test(item.word)) score += 2; // capital / Hebrew word
    if (/\d/.test(item.word)) score += 3; // numbers/dates are quiz-worthy
    const freq = wordFreq.get(lw) || 1;
    if (freq >= 2 && freq <= 5) score += 2; // recurring key term
    if (freq / totalDocs > 0.6) score -= 3; // too generic across the doc

    if (score > bestScore) { bestScore = score; best = item; }
  }
  if (!best || bestScore < 3) return null;
  return best;
}

function _wrapCloze(sentence, word, charIndex) {
  // Replace only the occurrence at charIndex to keep the rest intact.
  const before = sentence.slice(0, charIndex);
  const after = sentence.slice(charIndex + word.length);
  return before + '{{c1::' + word + '}}' + after;
}

/* ---- Tokenisation ---- */
function _words(text) {
  const m = text.match(/[\p{L}\p{N}][\p{L}\p{N}'\-]*/gu);
  return m || [];
}

function _wordsWithIndex(text) {
  const out = [];
  const re = /[\p{L}\p{N}][\p{L}\p{N}'\-]*/gu;
  let m;
  while ((m = re.exec(text)) !== null) {
    out.push({ word: m[0], index: m.index });
  }
  return out;
}

function _splitSentences(text) {
  // Split on sentence-ending punctuation followed by whitespace + a letter.
  const parts = text.split(/(?<=[.!?。])\s+(?=[\p{Lu}\p{L}])/u);
  return parts.map((s) => s.trim()).filter(Boolean);
}

/* ---- De-dup ---- */
function _dedupe(drafts) {
  const seen = new Set();
  const out = [];
  for (const d of drafts) {
    const key = d.type + '|' + (d.front || '').slice(0, 80) + '|' + (d.back || '').slice(0, 40);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(d);
  }
  return out;
}

window.Heuristics = {
  generateDrafts,
  // exported for testing
  _splitSentences,
  _pickClozeWord,
  _estimateBodyFontSize,
};
