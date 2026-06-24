// מצב כתיבה — הקלדת ההגדרה ובדיקה גמישה
import { getSet } from '../storage.js';
import { appEl, escapeHtml, go, shuffle, normalize } from '../utils.js';
import { studyHeader, resultScreen } from './shared.js';

export function renderWrite({ id }) {
  const app = appEl();
  const set = getSet(id);
  if (!set || set.cards.length === 0) return go(`/set/${id}`);

  let queue = shuffle(set.cards.slice());
  const total = queue.length;
  let answered = 0;
  let correctCount = 0;
  let state = 'input'; // input | checked

  function render() {
    if (queue.length === 0) return finish();
    const card = queue[0];
    state = 'input';

    app.innerHTML = `
      <section class="view study">
        ${studyHeader(set, 'כתיבה', answered + 1, total)}
        <div class="quiz-prompt">
          <span class="face-tag">כתבו את ההגדרה של</span>
          <h2 class="quiz-term">${escapeHtml(card.term)}</h2>
        </div>
        <form id="writeForm" class="write-form" autocomplete="off">
          <input type="text" id="answerInput" class="write-input" placeholder="הקלידו כאן את התשובה…" />
          <p class="feedback" id="feedback"></p>
          <div class="study-controls">
            <button type="submit" class="btn primary" id="checkBtn">בדיקה</button>
            <button type="button" class="btn link" id="dontKnowBtn">לא יודע/ת</button>
          </div>
        </form>
      </section>
    `;

    const input = app.querySelector('#answerInput');
    input.focus();
    app.querySelector('#writeForm').addEventListener('submit', (e) => {
      e.preventDefault();
      handleSubmit(card);
    });
    app.querySelector('#dontKnowBtn').addEventListener('click', () => reveal(card, false));
  }

  function handleSubmit(card) {
    if (state === 'checked') return nextAfterCheck(card);
    const input = app.querySelector('#answerInput');
    const val = input.value;
    const correct = normalize(val) === normalize(card.def) && normalize(val) !== '';
    if (correct) {
      correctCount++;
      reveal(card, true);
    } else {
      reveal(card, false, val);
    }
  }

  function reveal(card, isCorrect, typed = '') {
    state = 'checked';
    answered++;
    const feedback = app.querySelector('#feedback');
    const input = app.querySelector('#answerInput');
    const checkBtn = app.querySelector('#checkBtn');
    input.disabled = true;
    input.classList.add(isCorrect ? 'correct' : 'wrong');

    if (isCorrect) {
      feedback.textContent = 'מצוין, נכון! ✅';
      feedback.className = 'feedback ok';
      queue.shift();
    } else {
      feedback.innerHTML = `התשובה הנכונה: <strong>${escapeHtml(card.def)}</strong>`;
      feedback.className = 'feedback bad';
      const c = queue.shift();
      queue.push(c); // חזרה לסוף התור
    }
    checkBtn.textContent = 'המשך →';
    checkBtn.focus();

    // Enter ממשיך לכרטיס הבא
    const onKey = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.removeEventListener('keydown', onKey);
        nextAfterCheck(card);
      }
    };
    document.addEventListener('keydown', onKey);
  }

  function nextAfterCheck() {
    render();
  }

  function finish() {
    const accuracy = answered ? Math.round((correctCount / answered) * 100) : 0;
    app.innerHTML = resultScreen(set, {
      title: 'כל הכבוד, סיימתם!',
      lines: [
        `${correctCount} תשובות נכונות מתוך ${answered} ניסיונות (${accuracy}%)`,
      ],
      primary: '🔁 לתרגל שוב',
    });
    app.querySelector('#resultPrimary')?.addEventListener('click', () => {
      queue = shuffle(set.cards.slice());
      answered = 0; correctCount = 0;
      render();
    });
  }

  render();
}
