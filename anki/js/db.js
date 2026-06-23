'use strict';

/* ============================================================
 * db.js — IndexedDB wrapper
 * Stores: decks, cards, reviewLog, settings
 * Provides open/upgrade + generic CRUD and indexed queries.
 * No DOM access here; pure data layer.
 * ========================================================== */

const DB_NAME = 'ankiPwaDB';
const DB_VERSION = 1;

let _dbPromise = null;

/* ---- Open / upgrade ---- */
function openDB() {
  if (_dbPromise) return _dbPromise;
  _dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = req.result;

      if (!db.objectStoreNames.contains('decks')) {
        const decks = db.createObjectStore('decks', { keyPath: 'id' });
        decks.createIndex('by_name', 'name', { unique: false });
      }

      if (!db.objectStoreNames.contains('cards')) {
        const cards = db.createObjectStore('cards', { keyPath: 'id' });
        cards.createIndex('by_deck', 'deckId', { unique: false });
        cards.createIndex('by_due', 'dueDate', { unique: false });
        cards.createIndex('by_deck_due', ['deckId', 'dueDate'], { unique: false });
        cards.createIndex('by_status', 'status', { unique: false });
      }

      if (!db.objectStoreNames.contains('reviewLog')) {
        const log = db.createObjectStore('reviewLog', { keyPath: 'id', autoIncrement: true });
        log.createIndex('by_card', 'cardId', { unique: false });
        log.createIndex('by_date', 'reviewedAt', { unique: false });
      }

      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return _dbPromise;
}

/* ---- Generic helpers ---- */
async function _tx(stores, mode) {
  const db = await openDB();
  return db.transaction(stores, mode);
}

function _wrap(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function put(store, value) {
  const tx = await _tx(store, 'readwrite');
  const result = _wrap(tx.objectStore(store).put(value));
  await _txDone(tx);
  return result;
}

async function putMany(store, values) {
  if (!values.length) return;
  const tx = await _tx(store, 'readwrite');
  const os = tx.objectStore(store);
  for (const v of values) os.put(v);
  await _txDone(tx);
}

async function get(store, key) {
  const tx = await _tx(store, 'readonly');
  return _wrap(tx.objectStore(store).get(key));
}

async function getAll(store) {
  const tx = await _tx(store, 'readonly');
  return _wrap(tx.objectStore(store).getAll());
}

async function del(store, key) {
  const tx = await _tx(store, 'readwrite');
  tx.objectStore(store).delete(key);
  await _txDone(tx);
}

async function clearStore(store) {
  const tx = await _tx(store, 'readwrite');
  tx.objectStore(store).clear();
  await _txDone(tx);
}

/* Query an index, optionally with an IDBKeyRange. */
async function queryIndex(store, indexName, range) {
  const tx = await _tx(store, 'readonly');
  const idx = tx.objectStore(store).index(indexName);
  return _wrap(idx.getAll(range || null));
}

function _txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/* ---- Domain helpers ---- */

async function getDeck(id) { return get('decks', id); }
async function getAllDecks() { return getAll('decks'); }
async function saveDeck(deck) { return put('decks', deck); }

async function getCardsByDeck(deckId) {
  return queryIndex('cards', 'by_deck', IDBKeyRange.only(deckId));
}

async function getAllCards() { return getAll('cards'); }

/* Cards in a deck that are due at or before `nowIso`. */
async function getDueCardsByDeck(deckId, nowIso) {
  const lower = [deckId, ''];
  const upper = [deckId, nowIso];
  const range = IDBKeyRange.bound(lower, upper);
  const cards = await queryIndex('cards', 'by_deck_due', range);
  return cards.filter((c) => c.status !== 'suspended');
}

/* New (never-studied) cards in a deck, oldest first. */
async function getNewCardsByDeck(deckId) {
  const cards = await getCardsByDeck(deckId);
  return cards
    .filter((c) => c.status === 'new')
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}

async function saveSettings(value) {
  return put('settings', { key: 'config', value });
}

async function loadSettings() {
  const row = await get('settings', 'config');
  return row ? row.value : null;
}

async function addReviewLog(entry) {
  return put('reviewLog', entry);
}

async function getAllReviewLog() { return getAll('reviewLog'); }

/* Commit a batch of new cards (and optionally a new deck) atomically. */
async function commitCards(deck, cards) {
  const tx = await _tx(['decks', 'cards'], 'readwrite');
  if (deck) tx.objectStore('decks').put(deck);
  const cs = tx.objectStore('cards');
  for (const c of cards) cs.put(c);
  await _txDone(tx);
}

/* Delete a deck and every card belonging to it. */
async function deleteDeckCascade(deckId) {
  const cards = await getCardsByDeck(deckId);
  const tx = await _tx(['decks', 'cards'], 'readwrite');
  tx.objectStore('decks').delete(deckId);
  const cs = tx.objectStore('cards');
  for (const c of cards) cs.delete(c.id);
  await _txDone(tx);
}

window.DB = {
  openDB,
  put, putMany, get, getAll, del, clearStore, queryIndex,
  getDeck, getAllDecks, saveDeck,
  getCardsByDeck, getAllCards, getDueCardsByDeck, getNewCardsByDeck,
  saveSettings, loadSettings,
  addReviewLog, getAllReviewLog,
  commitCards, deleteDeckCascade,
};
