// שכבת אחסון מקומי (localStorage) — סטים, כרטיסים, סטטיסטיקות ומצב SRS
import { sampleSets } from './samples.js';
import { freshSrs, isDue, todayStr } from './srs.js';
import { uid } from './utils.js';

const KEY = 'quizlet_he_v1';

let state = null;

// טעינת המצב מהאחסון; בהפעלה ראשונה נטענים סטי הדוגמה
export function loadState() {
  if (state) return state;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      state = JSON.parse(raw);
      // השלמת שדות חסרים (תאימות לאחור)
      state.sets = state.sets || [];
      state.stats = state.stats || { studiedToday: 0, lastStudyDate: null };
      state.sets.forEach((s) => {
        s.cards = s.cards || [];
        s.cards.forEach((c) => { if (!c.srs) c.srs = freshSrs(); });
      });
      return state;
    }
  } catch (e) {
    console.warn('שגיאה בטעינת נתונים, מתחילים מחדש', e);
  }
  state = { sets: sampleSets(), stats: { studiedToday: 0, lastStudyDate: null } };
  saveState();
  return state;
}

// שמירת המצב לאחסון
export function saveState() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.error('שגיאה בשמירה', e);
    alert('לא ניתן לשמור — ייתכן שהאחסון מלא.');
  }
}

export function getSets() {
  return loadState().sets;
}

export function getSet(id) {
  return loadState().sets.find((s) => s.id === id) || null;
}

// יצירה או עדכון של סט
export function upsertSet(set) {
  const st = loadState();
  const idx = st.sets.findIndex((s) => s.id === set.id);
  if (idx === -1) st.sets.push(set);
  else st.sets[idx] = set;
  saveState();
  return set;
}

// יצירת סט חדש ריק
export function createSet(title = 'סט חדש', description = '') {
  const set = {
    id: uid(),
    title,
    description,
    createdAt: new Date().toISOString(),
    cards: [],
  };
  upsertSet(set);
  return set;
}

export function deleteSet(id) {
  const st = loadState();
  st.sets = st.sets.filter((s) => s.id !== id);
  saveState();
}

// הוספה/עדכון כרטיס בתוך סט
export function upsertCard(setId, card) {
  const set = getSet(setId);
  if (!set) return null;
  if (!card.id) {
    card.id = uid();
    card.srs = card.srs || freshSrs();
    set.cards.push(card);
  } else {
    const idx = set.cards.findIndex((c) => c.id === card.id);
    if (idx === -1) set.cards.push(card);
    else set.cards[idx] = { ...set.cards[idx], ...card };
  }
  saveState();
  return card;
}

export function deleteCard(setId, cardId) {
  const set = getSet(setId);
  if (!set) return;
  set.cards = set.cards.filter((c) => c.id !== cardId);
  saveState();
}

// עדכון מצב ה-SRS של כרטיס לאחר חזרה
export function updateCardSrs(setId, cardId, srs) {
  const set = getSet(setId);
  if (!set) return;
  const card = set.cards.find((c) => c.id === cardId);
  if (card) {
    card.srs = srs;
    saveState();
  }
}

// כל הכרטיסים שמועדים לחזרה — מכל הסטים או מסט ספציפי
export function getDueCards(setId = null) {
  const sets = setId ? [getSet(setId)].filter(Boolean) : getSets();
  const due = [];
  sets.forEach((set) => {
    set.cards.forEach((card) => {
      if (isDue(card.srs)) due.push({ setId: set.id, setTitle: set.title, card });
    });
  });
  return due;
}

// ספירת מועדים לחזרה לכל סט (להצגה בספרייה)
export function dueCount(setId) {
  return getDueCards(setId).length;
}

// תיעוד פעילות לימוד יומית
export function recordStudied(n = 1) {
  const st = loadState();
  const today = todayStr();
  if (st.stats.lastStudyDate !== today) {
    st.stats.studiedToday = 0;
    st.stats.lastStudyDate = today;
  }
  st.stats.studiedToday += n;
  saveState();
}

// ייצוא כל הנתונים כמחרוזת JSON
export function exportJson() {
  return JSON.stringify(loadState(), null, 2);
}

// ייבוא נתונים ממחרוזת JSON (מחליף את המצב הקיים)
export function importJson(text) {
  const parsed = JSON.parse(text);
  if (!parsed || !Array.isArray(parsed.sets)) {
    throw new Error('מבנה קובץ לא תקין');
  }
  state = {
    sets: parsed.sets,
    stats: parsed.stats || { studiedToday: 0, lastStudyDate: null },
  };
  state.sets.forEach((s) => {
    s.id = s.id || uid();
    s.cards = s.cards || [];
    s.cards.forEach((c) => {
      c.id = c.id || uid();
      if (!c.srs) c.srs = freshSrs();
    });
  });
  saveState();
  return state;
}
