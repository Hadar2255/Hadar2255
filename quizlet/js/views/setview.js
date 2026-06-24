// מסך סט בודד — בחירת מצב לימוד ותצוגת הכרטיסים
import { getSet, dueCount } from '../storage.js';
import { appEl, escapeHtml, go } from '../utils.js';

const MODES = [
  { key: 'flashcards', icon: '🃏', label: 'כרטיסיות', desc: 'הפכו כרטיסים וחזרו על החומר' },
  { key: 'learn', icon: '🎯', label: 'לימוד', desc: 'שאלות אמריקאיות עם משוב' },
  { key: 'write', icon: '⌨️', label: 'כתיבה', desc: 'הקלידו את התשובה הנכונה' },
  { key: 'match', icon: '🧩', label: 'התאמה', desc: 'התאימו זוגות נגד שעון' },
];

export function renderSetView({ id }) {
  const app = appEl();
  const set = getSet(id);
  if (!set) {
    app.innerHTML = `<section class="view"><div class="empty">הסט לא נמצא.</div></section>`;
    return;
  }
  const due = dueCount(id);
  const empty = set.cards.length === 0;

  app.innerHTML = `
    <section class="view">
      <div class="set-header">
        <div>
          <h2>${escapeHtml(set.title)}</h2>
          ${set.description ? `<p class="muted">${escapeHtml(set.description)}</p>` : ''}
          <p class="muted small">${set.cards.length} כרטיסים${due ? ` · ${due} מועדים לחזרה היום` : ''}</p>
        </div>
        <button class="btn ghost" id="editSet">✏️ עריכה</button>
      </div>

      ${empty
        ? `<div class="empty">אין כרטיסים בסט. <a href="#/edit/${id}">הוסיפו כרטיסים</a> כדי להתחיל ללמוד.</div>`
        : `
        <div class="mode-grid">
          <button class="mode-card review" data-mode="review" ${due ? '' : 'disabled'}>
            <span class="mode-icon">🔁</span>
            <span class="mode-label">חזרה מרווחת</span>
            <span class="mode-desc">${due ? `${due} כרטיסים מחכים לכם` : 'אין כרטיסים לחזרה כרגע'}</span>
          </button>
          ${MODES.map((m) => `
            <button class="mode-card" data-mode="${m.key}">
              <span class="mode-icon">${m.icon}</span>
              <span class="mode-label">${m.label}</span>
              <span class="mode-desc">${m.desc}</span>
            </button>
          `).join('')}
        </div>

        <h3 class="section-title">הכרטיסים בסט</h3>
        <ul class="card-list">
          ${set.cards.map((c) => `
            <li class="card-row">
              <span class="term">${escapeHtml(c.term)}</span>
              <span class="sep">—</span>
              <span class="def">${escapeHtml(c.def)}</span>
            </li>
          `).join('')}
        </ul>
      `}
    </section>
  `;

  app.querySelector('#editSet').addEventListener('click', () => go(`/edit/${id}`));

  app.querySelectorAll('.mode-card').forEach((btn) => {
    if (btn.disabled) return;
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (mode === 'review') go(`/review/${id}`);
      else go(`/study/${mode}/${id}`);
    });
  });
}
