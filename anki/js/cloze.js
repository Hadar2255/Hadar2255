'use strict';

/* ============================================================
 * cloze.js — Cloze deletion parsing and rendering.
 * Syntax: {{c1::hidden text}} or {{c1::hidden text::hint}}
 * One source text can contain several numbered blanks (c1, c2, …);
 * each number is studied as its own card (activeClozeIndex).
 * ========================================================== */

const CLOZE_RE = /\{\{c(\d+)::(.*?)(?:::(.*?))?\}\}/g;

/* Distinct cloze numbers present in a text, sorted ascending. */
function clozeIndexes(text) {
  const set = new Set();
  let m;
  CLOZE_RE.lastIndex = 0;
  while ((m = CLOZE_RE.exec(text)) !== null) {
    set.add(parseInt(m[1], 10));
  }
  return Array.from(set).sort((a, b) => a - b);
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/*
 * Render the QUESTION side for a given active cloze number.
 * The active blank becomes [...] (or [hint]); other blanks reveal
 * their text inline (Anki behaviour).
 */
function renderQuestion(text, activeIndex) {
  CLOZE_RE.lastIndex = 0;
  return text.replace(CLOZE_RE, (full, num, answer, hint) => {
    const n = parseInt(num, 10);
    if (n === activeIndex) {
      const label = hint ? escapeHtml(hint) : '. . .';
      return '<span class="cloze-blank">[' + label + ']</span>';
    }
    return escapeHtml(answer);
  });
}

/*
 * Render the ANSWER side: the active blank is revealed and
 * highlighted; other blanks shown as plain text.
 */
function renderAnswer(text, activeIndex) {
  CLOZE_RE.lastIndex = 0;
  return text.replace(CLOZE_RE, (full, num, answer) => {
    const n = parseInt(num, 10);
    const safe = escapeHtml(answer);
    if (n === activeIndex) {
      return '<span class="cloze-reveal">' + safe + '</span>';
    }
    return safe;
  });
}

/* Strip all cloze markup, leaving plain readable text. */
function stripCloze(text) {
  CLOZE_RE.lastIndex = 0;
  return text.replace(CLOZE_RE, (full, num, answer) => answer);
}

/* True if the text contains at least one valid cloze marker. */
function hasCloze(text) {
  CLOZE_RE.lastIndex = 0;
  return CLOZE_RE.test(text);
}

/* Next free cloze number for wrapping a new selection. */
function nextClozeNumber(text) {
  const idx = clozeIndexes(text);
  return idx.length ? idx[idx.length - 1] + 1 : 1;
}

window.Cloze = {
  clozeIndexes,
  renderQuestion,
  renderAnswer,
  stripCloze,
  hasCloze,
  nextClozeNumber,
  escapeHtml,
};
