// מצב לימוד — שאלות אמריקאיות עם משוב
import { getSet } from '../storage.js';
import { appEl, escapeHtml, go, shuffle } from '../utils.js';
import { studyHeader, resultScreen } from './shared.js';

export function renderLearn({ id }) {
  const app = appEl();
  const set = getSet(id);
  if (!set || set.cards.length === 0) return go(`/set/${id}`);

  const allDefs = set.cards.map((c) => c.def);
  let queue = shuffle(set.cards.slice());
  const total = queue.length;
  let answered = 0;
  let correctCount = 0;
  let locked = false;
  let active = true; // למניעת רינדור לאחר יציאה מהמסך (timeout תלוי)

  function buildOptions(card) {
    const distractors = shuffle(allDefs.filter((d) => d !== card.def)).slice(0, 3);
    return shuffle([card.def, ...distractors]);
  }

  function render() {
    if (!active) return;
    if (queue.length === 0) return finish();
    const card = queue[0];
    const options = buildOptions(card);
    locked = false;

    app.innerHTML = `
      <section class="view study">
        ${studyHeader(set, 'לימוד', answered + 1, total)}
        <div class="quiz-prompt">
          <span class="face-tag">מהי ההגדרה של</span>
          <h2 class="quiz-term">${escapeHtml(card.term)}</h2>
        </div>
        <div class="options">
          ${options.map((opt, idx) => `
            <button class="option" data-def="${escapeHtml(opt)}">
              <span class="option-num">${idx + 1}</span>
              <span>${escapeHtml(opt)}</span>
            </button>
          `).join('')}
        </div>
        <p class="feedback" id="feedback"></p>
      </section>
    `;

    app.querySelectorAll('.option').forEach((btn) => {
      btn.addEventListener('click', () => choose(btn, card));
    });
  }

  function choose(btn, card) {
    if (locked) return;
    locked = true;
    const chosen = btn.dataset.def;
    const isCorrect = chosen === card.def;
    const feedback = app.querySelector('#feedback');

    app.querySelectorAll('.option').forEach((b) => {
      b.disabled = true;
      if (b.dataset.def === card.def) b.classList.add('correct');
      else if (b === btn) b.classList.add('wrong');
    });

    answered++;
    if (isCorrect) {
      correctCount++;
      feedback.textContent = 'נכון! ✅';
      feedback.className = 'feedback ok';
      queue.shift();
    } else {
      feedback.innerHTML = `לא מדויק. התשובה: <strong>${escapeHtml(card.def)}</strong>`;
      feedback.className = 'feedback bad';
      // החזרת הכרטיס לסוף התור לחזרה
      const c = queue.shift();
      queue.push(c);
    }

    setTimeout(render, isCorrect ? 700 : 1600);
  }

  function finish() {
    const accuracy = total ? Math.round((correctCount / answered) * 100) : 0;
    app.innerHTML = resultScreen(set, {
      title: 'סיימתם את מצב הלימוד!',
      lines: [
        `ענית נכון על ${correctCount} מתוך ${answered} ניסיונות (${accuracy}%)`,
        'כל הכרטיסים נענו נכון לפחות פעם אחת 💪',
      ],
      primary: '🔁 ללמוד שוב',
    });
    app.querySelector('#resultPrimary')?.addEventListener('click', () => {
      queue = shuffle(set.cards.slice());
      answered = 0; correctCount = 0;
      render();
    });
  }

  // קיצורי מקלדת 1–4
  function onKey(e) {
    const n = Number(e.key);
    if (n >= 1 && n <= 4) {
      const btns = app.querySelectorAll('.option');
      btns[n - 1]?.click();
    }
  }
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', function cleanup() {
    active = false;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', cleanup);
  });

  render();
}
