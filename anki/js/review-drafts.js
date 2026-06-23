'use strict';

/* ============================================================
 * review-drafts.js — Review/edit auto-generated drafts before
 * saving. Drafts live only in memory until committed. The user can
 * edit text, switch basic<->cloze, discard, pick/select cards, and
 * assign them to a new or existing deck.
 * ========================================================== */

const SOURCE_LABELS = {
  term: 'הגדרה',
  heading: 'כותרת',
  bullet: 'רשימה',
  cloze: 'השלמה',
};

const ReviewDrafts = {
  drafts: [], // { id, type, front, back, source, keep }
  suggestedDeckName: '',

  init() {
    UI.$('#drafts-commit').addEventListener('click', () => ReviewDrafts.commit());
    UI.$('#drafts-cancel').addEventListener('click', () => ReviewDrafts.cancel());
    UI.$('#drafts-select-all').addEventListener('click', () => ReviewDrafts.setAll(true));
    UI.$('#drafts-select-none').addEventListener('click', () => ReviewDrafts.setAll(false));
  },

  async open(rawDrafts, suggestedDeckName) {
    this.drafts = rawDrafts.map((d) => ({
      id: crypto.randomUUID(),
      type: d.type,
      front: d.front || '',
      back: d.back || '',
      source: d.source || '',
      keep: true,
    }));
    this.suggestedDeckName = suggestedDeckName || 'חפיסה חדשה';
    await this._renderDeckPicker();
    this._renderList();
    UI.showScreen('drafts');
  },

  async _renderDeckPicker() {
    const sel = UI.$('#drafts-deck-select');
    sel.innerHTML = '';
    sel.appendChild(UI.el('option', { value: '__new__', text: 'חפיסה חדשה ▸ ' + this.suggestedDeckName }));
    const decks = await DB.getAllDecks();
    decks.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'he'));
    for (const d of decks) {
      sel.appendChild(UI.el('option', { value: d.id, text: d.name }));
    }
  },

  setAll(keep) {
    this.drafts.forEach((d) => { d.keep = keep; });
    this._renderList();
  },

  _renderList() {
    const host = UI.$('#drafts-list');
    host.innerHTML = '';
    const kept = this.drafts.filter((d) => d.keep).length;
    UI.$('#drafts-count').textContent = kept + ' / ' + this.drafts.length;

    for (const d of this.drafts) {
      host.appendChild(this._renderCard(d));
    }
  },

  _renderCard(d) {
    const wrap = UI.el('div', { class: 'draft-card' + (d.keep ? '' : ' dropped') });

    // Header: keep checkbox + source tag + discard
    const head = UI.el('div', { class: 'draft-head' });
    const keep = UI.el('input', { type: 'checkbox' });
    keep.checked = d.keep;
    keep.addEventListener('change', () => {
      d.keep = keep.checked;
      wrap.classList.toggle('dropped', !d.keep);
      this._updateCount();
    });
    head.appendChild(keep);
    head.appendChild(UI.el('span', { class: 'source-tag source-' + d.source,
      text: SOURCE_LABELS[d.source] || 'אחר' }));
    const spacer = UI.el('span', { class: 'flex-spacer' });
    head.appendChild(spacer);
    // Type toggle
    const toggle = UI.el('button', { class: 'mini-toggle',
      text: d.type === 'cloze' ? 'השלמה' : 'בסיסי',
      onclick: () => this._toggleType(d, wrap) });
    head.appendChild(toggle);
    head.appendChild(UI.el('button', { class: 'icon-btn danger', text: '✕',
      title: 'השלך', onclick: () => { d.keep = false; wrap.classList.add('dropped'); keep.checked = false; this._updateCount(); } }));
    wrap.appendChild(head);

    // Body fields
    wrap.appendChild(this._renderFields(d));
    return wrap;
  },

  _renderFields(d) {
    const body = UI.el('div', { class: 'draft-body' });
    if (d.type === 'cloze') {
      const ta = UI.el('textarea', { class: 'ta cloze-ta', rows: '3',
        placeholder: 'טקסט עם {{c1::מילה מוסתרת}}' });
      ta.value = d.front;
      ta.addEventListener('input', () => { d.front = ta.value; });
      const tools = UI.el('div', { class: 'cloze-tools' });
      tools.appendChild(UI.el('button', { class: 'mini-btn', text: 'הסתר בחירה',
        onclick: () => this._wrapSelection(ta, d) }));
      tools.appendChild(UI.el('span', { class: 'hint', text: 'בחר טקסט ולחץ "הסתר בחירה"' }));
      body.appendChild(UI.el('label', { text: 'טקסט השלמה' }));
      body.appendChild(ta);
      body.appendChild(tools);
    } else {
      const front = UI.el('textarea', { class: 'ta', rows: '2', placeholder: 'צד קדמי' });
      front.value = d.front;
      front.addEventListener('input', () => { d.front = front.value; });
      const back = UI.el('textarea', { class: 'ta', rows: '3', placeholder: 'צד אחורי' });
      back.value = d.back;
      back.addEventListener('input', () => { d.back = back.value; });
      body.appendChild(UI.el('label', { text: 'שאלה' }));
      body.appendChild(front);
      body.appendChild(UI.el('label', { text: 'תשובה' }));
      body.appendChild(back);
    }
    return body;
  },

  _toggleType(d, wrap) {
    if (d.type === 'basic') {
      d.type = 'cloze';
      // basic -> cloze: front becomes cloze source; keep back as extra.
      if (!Cloze.hasCloze(d.front)) {
        // nothing wrapped yet; leave text as-is for the user to wrap.
      }
    } else {
      d.type = 'basic';
      // cloze -> basic: strip markup into front; keep back.
      d.front = Cloze.stripCloze(d.front);
    }
    // Re-render just this card.
    const fresh = this._renderCard(d);
    wrap.replaceWith(fresh);
  },

  _wrapSelection(ta, d) {
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    if (start === end) { UI.toast('בחר טקסט קודם'); return; }
    const n = Cloze.nextClozeNumber(ta.value);
    const sel = ta.value.slice(start, end);
    ta.value = ta.value.slice(0, start) + '{{c' + n + '::' + sel + '}}' + ta.value.slice(end);
    d.front = ta.value;
  },

  _updateCount() {
    const kept = this.drafts.filter((d) => d.keep).length;
    UI.$('#drafts-count').textContent = kept + ' / ' + this.drafts.length;
  },

  async commit() {
    const kept = this.drafts.filter((d) => d.keep);
    if (!kept.length) { UI.toast('לא נבחרו כרטיסים', 'error'); return; }

    // Resolve deck.
    const sel = UI.$('#drafts-deck-select');
    let deck = null;
    let deckId;
    const now = new Date().toISOString();
    if (sel.value === '__new__') {
      deckId = crypto.randomUUID();
      deck = { id: deckId, name: this.suggestedDeckName, createdAt: now,
        sourceFilename: this.suggestedDeckName, description: null };
    } else {
      deckId = sel.value;
      deck = await DB.getDeck(deckId);
    }

    const cards = [];
    for (const d of kept) {
      const front = (d.front || '').trim();
      if (!front) continue;
      if (d.type === 'cloze') {
        const idxs = Cloze.clozeIndexes(front);
        // One card row per distinct cloze number (Anki-style siblings).
        // If no markers were added, wrap the whole text as a single c1 card.
        const safeFront = idxs.length ? front : '{{c1::' + front + '}}';
        const realIdxs = idxs.length ? idxs : [1];
        for (const n of realIdxs) {
          cards.push(this._buildCard(deckId, 'cloze', safeFront, d.back, realIdxs, n, now));
        }
      } else {
        cards.push(this._buildCard(deckId, 'basic', front, d.back, [], null, now));
      }
    }

    if (!cards.length) { UI.toast('אין כרטיסים תקינים לשמירה', 'error'); return; }

    try {
      await DB.commitCards(deck, cards);
      UI.toast('נשמרו ' + cards.length + ' כרטיסים לחפיסה "' + deck.name + '"');
      this.drafts = [];
      UI.showScreen('decks');
    } catch (err) {
      UI.toast('שמירה נכשלה — הכרטיסים נשמרו במסך', 'error');
    }
  },

  _buildCard(deckId, type, front, back, clozeIndexes, activeClozeIndex, now) {
    return Object.assign({
      id: crypto.randomUUID(),
      deckId: deckId,
      type: type,
      front: front,
      back: (back || '').trim(),
      clozeIndexes: clozeIndexes,
      activeClozeIndex: activeClozeIndex,
      tags: [],
      createdAt: now,
      updatedAt: now,
    }, SRS.freshCardState(App.settings));
  },

  async cancel() {
    if (this.drafts.length) {
      const ok = await UI.confirmDialog('ביטול',
        'הכרטיסים שטרם נשמרו יימחקו. להמשיך?', 'בטל כרטיסים');
      if (!ok) return;
    }
    this.drafts = [];
    UI.showScreen('decks');
  },
};

window.ReviewDrafts = ReviewDrafts;
