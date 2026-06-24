// משחק התאמה — התאמת מושגים להגדרות נגד שעון
import { getSet } from '../storage.js';
import { appEl, escapeHtml, go, shuffle } from '../utils.js';
import { resultScreen } from './shared.js';

const MAX_PAIRS = 6;

export function renderMatch({ id }) {
  const app = appEl();
  const set = getSet(id);
  if (!set || set.cards.length === 0) return go(`/set/${id}`);

  const pool = shuffle(set.cards.slice()).slice(0, Math.min(MAX_PAIRS, set.cards.length));
  // אריחים: לכל כרטיס מושג + הגדרה, עם מזהה זוג משותף
  let tiles = shuffle(
    pool.flatMap((c) => [
      { pairId: c.id, text: c.term, kind: 'term' },
      { pairId: c.id, text: c.def, kind: 'def' },
    ]).map((t, i) => ({ ...t, tileId: i, matched: false }))
  );

  let firstSel = null;
  let matchedCount = 0;
  let mistakes = 0;
  let startTime = null;
  let timerId = null;
  let busy = false;

  function render() {
    app.innerHTML = `
      <section class="view study">
        <div class="study-head">
          <a class="btn link back" href="#/set/${set.id}">✕ סיום</a>
          <div class="study-title">
            <strong>${escapeHtml(set.title)}</strong>
            <span class="muted small">התאמה · זמן: <span id="timer">0.0</span> שׁנ׳</span>
          </div>
        </div>
        <p class="muted small center">לחצו על מושג ואז על ההגדרה התואמת</p>
        <div class="match-grid">
          ${tiles.map((t) => `
            <button class="match-tile ${t.matched ? 'gone' : ''}" data-tile="${t.tileId}">
              ${escapeHtml(t.text)}
            </button>
          `).join('')}
        </div>
      </section>
    `;

    app.querySelectorAll('.match-tile').forEach((btn) => {
      btn.addEventListener('click', () => onTileClick(Number(btn.dataset.tile)));
    });
  }

  function startTimer() {
    if (startTime) return;
    startTime = Date.now();
    timerId = setInterval(() => {
      const el = document.getElementById('timer');
      if (el) el.textContent = ((Date.now() - startTime) / 1000).toFixed(1);
    }, 100);
  }

  function onTileClick(tileId) {
    if (busy) return;
    const tile = tiles.find((t) => t.tileId === tileId);
    if (!tile || tile.matched) return;
    startTimer();

    const btn = app.querySelector(`[data-tile="${tileId}"]`);

    if (!firstSel) {
      firstSel = tile;
      btn.classList.add('selected');
      return;
    }
    if (firstSel.tileId === tileId) {
      // ביטול בחירה
      btn.classList.remove('selected');
      firstSel = null;
      return;
    }

    const firstBtn = app.querySelector(`[data-tile="${firstSel.tileId}"]`);
    if (firstSel.pairId === tile.pairId && firstSel.kind !== tile.kind) {
      // התאמה נכונה
      firstSel.matched = true;
      tile.matched = true;
      firstBtn.classList.add('gone');
      btn.classList.add('gone');
      firstBtn.classList.remove('selected');
      firstSel = null;
      matchedCount += 1;
      if (matchedCount === pool.length) finish();
    } else {
      // טעות
      mistakes++;
      busy = true;
      btn.classList.add('wrong-tile');
      firstBtn.classList.add('wrong-tile');
      setTimeout(() => {
        btn.classList.remove('wrong-tile');
        firstBtn.classList.remove('wrong-tile', 'selected');
        firstSel = null;
        busy = false;
      }, 600);
    }
  }

  function finish() {
    clearInterval(timerId);
    const seconds = ((Date.now() - startTime) / 1000).toFixed(1);
    app.innerHTML = resultScreen(set, {
      title: 'כל הזוגות הותאמו!',
      lines: [
        `זמן: ${seconds} שניות`,
        `טעויות: ${mistakes}`,
      ],
      primary: '🔁 לשחק שוב',
    });
    app.querySelector('#resultPrimary')?.addEventListener('click', () => renderMatch({ id }));
  }

  // ניקוי הטיימר במעבר מסך
  window.addEventListener('hashchange', function cleanup() {
    clearInterval(timerId);
    window.removeEventListener('hashchange', cleanup);
  });

  render();
}
