// מצב כרטיסיות — היפוך כרטיסים וניווט
import { getSet } from '../storage.js';
import { appEl, escapeHtml, go, shuffle } from '../utils.js';
import { studyHeader } from './shared.js';

export function renderFlashcards({ id }) {
  const app = appEl();
  const set = getSet(id);
  if (!set || set.cards.length === 0) return go(`/set/${id}`);

  let cards = set.cards.slice();
  let i = 0;
  let flipped = false;
  let termFirst = true; // האם הצד הקדמי הוא המושג

  function render() {
    const card = cards[i];
    const front = termFirst ? card.term : card.def;
    const back = termFirst ? card.def : card.term;

    app.innerHTML = `
      <section class="view study">
        ${studyHeader(set, 'כרטיסיות', i + 1, cards.length)}

        <div class="flashcard ${flipped ? 'flipped' : ''}" id="flashcard" tabindex="0" aria-label="כרטיס — לחצו להיפוך">
          <div class="flashcard-inner">
            <div class="flashcard-face front">
              <span class="face-tag">${termFirst ? 'מושג' : 'הגדרה'}</span>
              <div class="face-text">${escapeHtml(front)}</div>
              <span class="flip-hint">לחצו להיפוך (רווח)</span>
            </div>
            <div class="flashcard-face back">
              <span class="face-tag">${termFirst ? 'הגדרה' : 'מושג'}</span>
              <div class="face-text">${escapeHtml(back)}</div>
            </div>
          </div>
        </div>

        <div class="study-controls">
          <button class="btn ghost" id="prevBtn" ${i === 0 ? 'disabled' : ''}>← הקודם</button>
          <button class="btn ghost" id="flipBtn">🔄 היפוך</button>
          <button class="btn ghost" id="nextBtn" ${i === cards.length - 1 ? 'disabled' : ''}>הבא →</button>
        </div>
        <div class="study-controls">
          <button class="btn link" id="shuffleBtn">🔀 ערבוב</button>
          <button class="btn link" id="sideBtn">🔁 התחל מהצד השני</button>
        </div>
      </section>
    `;

    const fc = app.querySelector('#flashcard');
    fc.addEventListener('click', flip);
    fc.focus();
    app.querySelector('#flipBtn').addEventListener('click', flip);
    app.querySelector('#prevBtn').addEventListener('click', prev);
    app.querySelector('#nextBtn').addEventListener('click', next);
    app.querySelector('#shuffleBtn').addEventListener('click', () => {
      cards = shuffle(cards); i = 0; flipped = false; render();
    });
    app.querySelector('#sideBtn').addEventListener('click', () => {
      termFirst = !termFirst; flipped = false; render();
    });
  }

  function flip() { flipped = !flipped; render(); }
  function next() { if (i < cards.length - 1) { i++; flipped = false; render(); } }
  function prev() { if (i > 0) { i--; flipped = false; render(); } }

  function onKey(e) {
    if (e.key === ' ') { e.preventDefault(); flip(); }
    else if (e.key === 'ArrowLeft') next();
    else if (e.key === 'ArrowRight') prev();
  }
  document.addEventListener('keydown', onKey);
  // ניקוי מאזין במעבר מסך
  window.addEventListener('hashchange', function cleanup() {
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', cleanup);
  });

  render();
}
