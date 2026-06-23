'use strict';

/* ============================================================
 * export.js — Backup: export all data to versioned JSON, and
 * import with Merge or full Overwrite.
 * ========================================================== */

const SCHEMA_VERSION = 1;
const APP_VERSION = '1.0.0';

const ExportImport = {
  init() {
    UI.$('#export-btn').addEventListener('click', () => ExportImport.exportJSON());
    const input = UI.$('#import-json-input');
    input.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) ExportImport.importJSON(file);
      input.value = '';
    });
  },

  async exportJSON() {
    const data = {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      appVersion: APP_VERSION,
      decks: await DB.getAllDecks(),
      cards: await DB.getAllCards(),
      reviewLog: await DB.getAllReviewLog(),
      settings: App.settings,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 10);
    const a = UI.el('a', { href: url, download: 'anki-backup-' + stamp + '.json' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    UI.toast('הגיבוי יוצא');
  },

  async importJSON(file) {
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch (e) {
      UI.toast('קובץ לא תקין', 'error');
      return;
    }
    if (!data || !Array.isArray(data.decks) || !Array.isArray(data.cards)) {
      UI.toast('מבנה הקובץ אינו מתאים', 'error');
      return;
    }
    if (data.schemaVersion > SCHEMA_VERSION) {
      UI.toast('הקובץ נוצר בגרסה חדשה יותר — ייתכנו אי-התאמות', 'error');
    }

    const mode = await UI.modal({
      title: 'ייבוא גיבוי',
      body: 'נמצאו ' + data.decks.length + ' חפיסות ו-' + data.cards.length +
        ' כרטיסים. כיצד לייבא?',
      buttons: [
        { label: 'ביטול', value: 'cancel', kind: 'ghost' },
        { label: 'מיזוג', value: 'merge', kind: 'primary' },
        { label: 'החלפה מלאה', value: 'overwrite', kind: 'danger' },
      ],
    });
    if (mode === 'cancel') return;

    if (mode === 'overwrite') {
      await ExportImport._overwrite(data);
    } else {
      await ExportImport._merge(data);
    }
  },

  async _overwrite(data) {
    await DB.clearStore('decks');
    await DB.clearStore('cards');
    await DB.clearStore('reviewLog');
    await DB.putMany('decks', data.decks);
    await DB.putMany('cards', data.cards);
    // reviewLog uses autoIncrement keys; strip ids so they re-key cleanly.
    await DB.putMany('reviewLog', (data.reviewLog || []).map((r) => {
      const c = Object.assign({}, r); delete c.id; return c;
    }));
    if (data.settings) { App.settings = data.settings; await DB.saveSettings(data.settings); }
    UI.toast('יובאו ' + data.decks.length + ' חפיסות, ' + data.cards.length + ' כרטיסים');
    UI.showScreen('decks');
  },

  async _merge(data) {
    const existingDecks = await DB.getAllDecks();
    const existingCards = await DB.getAllCards();
    const existingLog = await DB.getAllReviewLog();

    // Map deck names -> existing deck id (case-insensitive).
    const nameToId = new Map();
    for (const d of existingDecks) nameToId.set((d.name || '').toLowerCase(), d.id);
    const existingDeckIds = new Set(existingDecks.map((d) => d.id));
    const cardById = new Map(existingCards.map((c) => [c.id, c]));

    const deckRemap = new Map(); // imported deckId -> resolved local deckId
    const decksToWrite = [];
    for (const d of data.decks) {
      const nameKey = (d.name || '').toLowerCase();
      if (nameToId.has(nameKey)) {
        deckRemap.set(d.id, nameToId.get(nameKey));
      } else if (existingDeckIds.has(d.id)) {
        // id collision with a different name — give it a fresh id.
        const newId = crypto.randomUUID();
        deckRemap.set(d.id, newId);
        decksToWrite.push(Object.assign({}, d, { id: newId }));
      } else {
        deckRemap.set(d.id, d.id);
        decksToWrite.push(d);
      }
    }

    let added = 0;
    let updated = 0;
    const cardsToWrite = [];
    for (const c of data.cards) {
      const deckId = deckRemap.get(c.deckId) || c.deckId;
      const local = cardById.get(c.id);
      if (local) {
        if ((c.updatedAt || '') > (local.updatedAt || '')) {
          cardsToWrite.push(Object.assign({}, c, { deckId: deckId }));
          updated++;
        }
      } else {
        cardsToWrite.push(Object.assign({}, c, { deckId: deckId }));
        added++;
      }
    }

    // reviewLog: dedupe on (cardId, reviewedAt).
    const seen = new Set(existingLog.map((r) => r.cardId + '|' + r.reviewedAt));
    const logToWrite = [];
    for (const r of (data.reviewLog || [])) {
      const key = r.cardId + '|' + r.reviewedAt;
      if (seen.has(key)) continue;
      seen.add(key);
      const copy = Object.assign({}, r); delete copy.id;
      logToWrite.push(copy);
    }

    await DB.putMany('decks', decksToWrite);
    await DB.putMany('cards', cardsToWrite);
    await DB.putMany('reviewLog', logToWrite);

    UI.toast('מיזוג: ' + decksToWrite.length + ' חפיסות, ' + added + ' חדשים, ' +
      updated + ' עודכנו');
    UI.showScreen('decks');
  },
};

window.ExportImport = ExportImport;
