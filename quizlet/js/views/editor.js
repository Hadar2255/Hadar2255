// עורך סט — עריכת כותרת, תיאור והכרטיסים
import { getSet, upsertSet } from '../storage.js';
import { appEl, escapeHtml, go, uid } from '../utils.js';
import { freshSrs } from '../srs.js';

export function renderEditor({ id }) {
  const app = appEl();
  const set = getSet(id);
  if (!set) {
    app.innerHTML = `<section class="view"><div class="empty">הסט לא נמצא.</div></section>`;
    return;
  }

  // עותק עבודה — נשמר רק בלחיצה על «שמירה»
  const draft = {
    ...set,
    cards: set.cards.map((c) => ({ ...c })),
  };
  if (draft.cards.length === 0) draft.cards.push(blankCard());

  function render() {
    app.innerHTML = `
      <section class="view editor">
        <div class="editor-head">
          <h2>עריכת סט</h2>
          <div class="editor-head-actions">
            <button class="btn ghost" id="cancelBtn">ביטול</button>
            <button class="btn primary" id="saveBtn">💾 שמירה</button>
          </div>
        </div>

        <label class="field">
          <span>כותרת הסט</span>
          <input type="text" id="titleInput" value="${escapeHtml(draft.title)}" placeholder="לדוגמה: אוצר מילים באנגלית" />
        </label>
        <label class="field">
          <span>תיאור (לא חובה)</span>
          <input type="text" id="descInput" value="${escapeHtml(draft.description || '')}" placeholder="על מה הסט הזה?" />
        </label>

        <h3 class="section-title">כרטיסים <span class="muted small">(${draft.cards.length})</span></h3>
        <div class="cards-edit" id="cardsEdit">
          ${draft.cards.map((c, i) => rowHtml(c, i)).join('')}
        </div>
        <button class="btn ghost add-card" id="addCardBtn">➕ הוספת כרטיס</button>
      </section>
    `;

    app.querySelector('#saveBtn').addEventListener('click', save);
    app.querySelector('#cancelBtn').addEventListener('click', () => go(`/set/${id}`));
    app.querySelector('#addCardBtn').addEventListener('click', () => {
      syncFromDom();
      draft.cards.push(blankCard());
      render();
      const inputs = app.querySelectorAll('.card-edit-row .term-input');
      inputs[inputs.length - 1]?.focus();
    });

    app.querySelectorAll('[data-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncFromDom();
        draft.cards.splice(Number(btn.dataset.remove), 1);
        if (draft.cards.length === 0) draft.cards.push(blankCard());
        render();
      });
    });
  }

  // קריאת ערכי הקלט מה-DOM אל ה-draft
  function syncFromDom() {
    draft.title = app.querySelector('#titleInput').value.trim() || 'סט ללא שם';
    draft.description = app.querySelector('#descInput').value.trim();
    app.querySelectorAll('.card-edit-row').forEach((row, i) => {
      if (!draft.cards[i]) return;
      draft.cards[i].term = row.querySelector('.term-input').value;
      draft.cards[i].def = row.querySelector('.def-input').value;
    });
  }

  function save() {
    syncFromDom();
    draft.cards = draft.cards.filter((c) => c.term.trim() || c.def.trim());
    upsertSet(draft);
    go(`/set/${id}`);
  }

  render();
}

function blankCard() {
  return { id: uid(), term: '', def: '', srs: freshSrs() };
}

function rowHtml(card, i) {
  return `
    <div class="card-edit-row" data-index="${i}">
      <span class="row-num">${i + 1}</span>
      <input class="term-input" type="text" value="${escapeHtml(card.term)}" placeholder="מושג / שאלה" />
      <input class="def-input" type="text" value="${escapeHtml(card.def)}" placeholder="הגדרה / תשובה" />
      <button class="icon-btn" data-remove="${i}" title="מחיקת כרטיס">🗑️</button>
    </div>
  `;
}
