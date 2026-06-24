// מסך הבית — ספריית הסטים
import { getSets, dueCount, createSet, deleteSet, exportJson, importJson } from '../storage.js';
import { getDueCards } from '../storage.js';
import { appEl, escapeHtml, go } from '../utils.js';

export function renderLibrary() {
  const app = appEl();
  const sets = getSets();
  const totalDue = getDueCards().length;

  app.innerHTML = `
    <section class="view">
      <div class="hero">
        <h2>הספרייה שלי</h2>
        <p class="muted">צרו סטים, למדו בכל מצב, וחזרו בדיוק בזמן הנכון בעזרת חזרה מרווחת.</p>
        <div class="hero-actions">
          <button class="btn primary" id="newSetBtn">➕ סט חדש</button>
          <button class="btn ghost" id="reviewAllBtn">
            🔁 חזרה יומית${totalDue ? ` <span class="badge">${totalDue}</span>` : ''}
          </button>
          <button class="btn ghost" id="importBtn">⬆️ ייבוא</button>
          <button class="btn ghost" id="exportBtn">⬇️ ייצוא</button>
          <input type="file" id="importFile" accept="application/json" hidden />
        </div>
      </div>

      ${sets.length === 0
        ? `<div class="empty">אין עדיין סטים. לחצו על «סט חדש» כדי להתחיל ✍️</div>`
        : `<div class="sets-grid">
            ${sets.map((s) => cardHtml(s)).join('')}
          </div>`}
    </section>
  `;

  app.querySelector('#newSetBtn').addEventListener('click', () => {
    const set = createSet();
    go(`/edit/${set.id}`);
  });

  app.querySelector('#reviewAllBtn').addEventListener('click', () => {
    if (totalDue === 0) {
      alert('אין כרגע כרטיסים לחזרה. כל הכבוד! 🎉');
      return;
    }
    go('/review');
  });

  app.querySelector('#exportBtn').addEventListener('click', doExport);
  app.querySelector('#importBtn').addEventListener('click', () =>
    app.querySelector('#importFile').click()
  );
  app.querySelector('#importFile').addEventListener('change', doImport);

  app.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const { action, id } = btn.dataset;
      if (action === 'delete') {
        const set = sets.find((s) => s.id === id);
        if (confirm(`למחוק את הסט «${set.title}»? פעולה זו אינה הפיכה.`)) {
          deleteSet(id);
          renderLibrary();
        }
      } else if (action === 'edit') {
        go(`/edit/${id}`);
      }
    });
  });

  // לחיצה על כרטיס סט → פתיחת מסך הסט
  app.querySelectorAll('.set-card').forEach((cardEl) => {
    cardEl.addEventListener('click', () => go(`/set/${cardEl.dataset.id}`));
  });
}

function cardHtml(set) {
  const count = set.cards.length;
  const due = dueCount(set.id);
  return `
    <article class="set-card" data-id="${set.id}" tabindex="0">
      <div class="set-card-head">
        <h3>${escapeHtml(set.title)}</h3>
        ${due ? `<span class="badge due" title="מועדים לחזרה">${due}</span>` : ''}
      </div>
      ${set.description ? `<p class="muted small">${escapeHtml(set.description)}</p>` : ''}
      <div class="set-card-foot">
        <span class="chip">${count} כרטיסים</span>
        <div class="set-card-actions">
          <button class="icon-btn" data-action="edit" data-id="${set.id}" title="עריכה">✏️</button>
          <button class="icon-btn" data-action="delete" data-id="${set.id}" title="מחיקה">🗑️</button>
        </div>
      </div>
    </article>
  `;
}

function doExport() {
  const blob = new Blob([exportJson()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `quizlet-he-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function doImport(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      importJson(reader.result);
      alert('הייבוא הושלם בהצלחה ✅');
      renderLibrary();
    } catch (err) {
      alert('ייבוא נכשל: ' + err.message);
    }
  };
  reader.readAsText(file);
}
