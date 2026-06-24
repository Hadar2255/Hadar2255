// מצב חזרה מרווחת — הלב של המערכת
import { getDueCards, getSet, updateCardSrs, recordStudied } from '../storage.js';
import { appEl, escapeHtml, go } from '../utils.js';
import { review as srsReview, RATINGS, nextIntervalLabel } from '../srs.js';
import { resultScreen } from './shared.js';

export function renderReview(params = {}) {
  const app = appEl();
  const setId = params.id || null;
  const set = setId ? getSet(setId) : null;
  const title = set ? set.title : 'כל הסטים';

  // תור הכרטיסים המועדים לחזרה
  let queue = getDueCards(setId);
  const startCount = queue.length;
  let reviewed = 0;
  let flipped = false;

  if (queue.length === 0) {
    app.innerHTML = resultScreen({ id: setId || '' }, {
      title: 'אין כרטיסים לחזרה כעת',
      lines: ['חזרתם על כל מה שהיה מתוכנן להיום. חזרו מאוחר יותר 👌'],
    });
    // הסתרת כפתורי "חזרה לסט" אם אין סט ספציפי
    if (!setId) {
      const back = app.querySelector('a[href^="#/set/"]');
      back?.remove();
    }
    return;
  }

  function render() {
    const item = queue[0];
    const card = item.card;

    app.innerHTML = `
      <section class="view study">
        <div class="study-head">
          <a class="btn link back" href="${setId ? `#/set/${setId}` : '#/'}">✕ סיום</a>
          <div class="study-title">
            <strong>חזרה מרווחת</strong>
            <span class="muted small">${escapeHtml(title)} · נותרו ${queue.length}</span>
          </div>
        </div>
        <div class="progress"><div class="progress-bar" style="width:${Math.round((reviewed / (reviewed + queue.length)) * 100)}%"></div></div>

        ${!setId ? `<p class="muted small center">מתוך הסט: ${escapeHtml(item.setTitle)}</p>` : ''}

        <div class="flashcard ${flipped ? 'flipped' : ''}" id="flashcard" tabindex="0">
          <div class="flashcard-inner">
            <div class="flashcard-face front">
              <span class="face-tag">מושג</span>
              <div class="face-text">${escapeHtml(card.term)}</div>
              <span class="flip-hint">לחצו כדי לחשוף את התשובה (רווח)</span>
            </div>
            <div class="flashcard-face back">
              <span class="face-tag">הגדרה</span>
              <div class="face-text">${escapeHtml(card.def)}</div>
            </div>
          </div>
        </div>

        ${flipped
          ? `<div class="rating-row">
              ${RATINGS.map((r, idx) => `
                <button class="rating-btn ${r.key}" data-q="${r.quality}">
                  <span class="rating-label">${r.label}</span>
                  <span class="rating-next">${nextIntervalLabel(card.srs, r.quality)}</span>
                  <span class="rating-key">${idx + 1}</span>
                </button>
              `).join('')}
            </div>
            <p class="muted small center">דרגו עד כמה זכרתם — כך נקבע מתי הכרטיס יחזור</p>`
          : `<div class="study-controls">
              <button class="btn primary" id="showBtn">חשיפת התשובה</button>
            </div>`}
      </section>
    `;

    const fc = app.querySelector('#flashcard');
    fc.addEventListener('click', flip);
    fc.focus();

    if (flipped) {
      app.querySelectorAll('.rating-btn').forEach((btn) => {
        btn.addEventListener('click', () => rate(Number(btn.dataset.q)));
      });
    } else {
      app.querySelector('#showBtn').addEventListener('click', flip);
    }
  }

  function flip() {
    flipped = true;
    render();
  }

  function rate(quality) {
    const item = queue.shift();
    const newSrs = srsReview(item.card.srs, quality);
    item.card.srs = newSrs;
    updateCardSrs(item.setId, item.card.id, newSrs);
    recordStudied(1);
    reviewed++;
    flipped = false;

    // אם "שוב" — מחזירים את הכרטיס לסוף התור לחזרה נוספת בסשן הנוכחי
    if (quality < 3) queue.push(item);

    if (queue.length === 0) finish();
    else render();
  }

  function finish() {
    app.innerHTML = resultScreen({ id: setId || '' }, {
      title: 'סיימתם את החזרה להיום!',
      lines: [
        `חזרתם על ${startCount} כרטיסים${reviewed > startCount ? ` (${reviewed} חזרות בסך הכול)` : ''}`,
        'הכרטיסים תוזמנו מחדש לפי הביצועים שלכם 📅',
      ],
    });
    if (!setId) app.querySelector('a[href^="#/set/"]')?.remove();
  }

  // קיצורי מקלדת: רווח להיפוך, 1–4 לדירוג
  function onKey(e) {
    if (e.key === ' ') { e.preventDefault(); if (!flipped) flip(); }
    else if (flipped && e.key >= '1' && e.key <= '4') {
      const idx = Number(e.key) - 1;
      if (RATINGS[idx]) rate(RATINGS[idx].quality);
    }
  }
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', function cleanup() {
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', cleanup);
  });

  render();
}
