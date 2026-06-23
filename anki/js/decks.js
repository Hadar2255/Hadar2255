'use strict';

/* ============================================================
 * decks.js — The Decks home screen: list decks with due/new
 * counts, start a study session, add a manual card, or delete.
 * ========================================================== */

const Decks = {
  async render() {
    const host = UI.$('#decks-list');
    host.innerHTML = '';
    const decks = await DB.getAllDecks();
    const nowIso = new Date().toISOString();

    if (!decks.length) {
      host.appendChild(UI.el('div', { class: 'empty-state', html:
        '<div class="empty-emoji">🗂️</div>' +
        '<p>אין עדיין חפיסות.</p>' +
        '<p class="muted">ייבא קובץ PDF או צור כרטיס ידני כדי להתחיל.</p>' }));
      return;
    }

    decks.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'he'));
    for (const deck of decks) {
      const cards = await DB.getCardsByDeck(deck.id);
      const due = cards.filter((c) => c.status !== 'suspended' && c.dueDate <= nowIso
        && c.status !== 'new').length;
      const newCount = cards.filter((c) => c.status === 'new').length;
      const total = cards.length;

      const card = UI.el('div', { class: 'deck-card' });
      card.appendChild(UI.el('div', { class: 'deck-main', onclick: () => Study.start(deck) }, [
        UI.el('div', { class: 'deck-name', text: deck.name }),
        UI.el('div', { class: 'deck-counts' }, [
          UI.el('span', { class: 'badge badge-due', text: 'לחזרה ' + due }),
          UI.el('span', { class: 'badge badge-new', text: 'חדשים ' + newCount }),
          UI.el('span', { class: 'badge badge-total', text: 'סה״כ ' + total }),
        ]),
      ]));
      const menu = UI.el('div', { class: 'deck-menu' });
      menu.appendChild(UI.el('button', { class: 'icon-btn', title: 'הוסף כרטיס',
        text: '＋', onclick: () => Decks.addManualCard(deck) }));
      menu.appendChild(UI.el('button', { class: 'icon-btn danger', title: 'מחק חפיסה',
        text: '🗑', onclick: () => Decks.deleteDeck(deck) }));
      card.appendChild(menu);
      host.appendChild(card);
    }
  },

  async deleteDeck(deck) {
    const ok = await UI.confirmDialog('מחיקת חפיסה',
      'למחוק את "' + deck.name + '" וכל הכרטיסים שבה? פעולה זו אינה הפיכה.', 'מחק');
    if (!ok) return;
    await DB.deleteDeckCascade(deck.id);
    UI.toast('החפיסה נמחקה');
    Decks.render();
  },

  async addManualCard(deck) {
    const body = UI.el('div', { class: 'manual-form' });
    const front = UI.el('textarea', { class: 'ta', placeholder: 'צד קדמי / שאלה', rows: '3' });
    const back = UI.el('textarea', { class: 'ta', placeholder: 'צד אחורי / תשובה', rows: '3' });
    body.appendChild(UI.el('label', { text: 'שאלה' }));
    body.appendChild(front);
    body.appendChild(UI.el('label', { text: 'תשובה' }));
    body.appendChild(back);
    const res = await UI.modal({
      title: 'כרטיס חדש — ' + deck.name,
      body: body,
      buttons: [
        { label: 'ביטול', value: false, kind: 'ghost' },
        { label: 'שמור', value: true, kind: 'primary' },
      ],
    });
    if (!res || !front.value.trim()) return;
    const now = new Date().toISOString();
    const card = Object.assign({
      id: crypto.randomUUID(),
      deckId: deck.id,
      type: 'basic',
      front: front.value.trim(),
      back: back.value.trim(),
      clozeIndexes: [],
      activeClozeIndex: null,
      tags: [],
      createdAt: now,
      updatedAt: now,
    }, SRS.freshCardState(App.settings));
    await DB.put('cards', card);
    UI.toast('הכרטיס נוסף');
    Decks.render();
  },
};

window.Decks = Decks;
