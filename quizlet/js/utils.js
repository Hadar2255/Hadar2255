// כלי עזר משותפים לאפליקציית הכרטיסיות

// יצירת מזהה ייחודי
export const uid = () =>
  (crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);

// בורר אלמנט קצר
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// ניווט באמצעות hash
export const go = (hash) => { location.hash = hash; };

// ערבוב מערך (Fisher–Yates) — מחזיר עותק חדש
export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// נרמול טקסט להשוואה גמישה (התעלמות מרישיות, ניקוד וריבוי רווחים)
export function normalize(s) {
  return (s || '')
    .trim()
    .toLowerCase()
    .replace(/[֑-ׇ]/g, '') // הסרת טעמים/ניקוד עברי
    .replace(/[.,!?;:'"()\-]/g, '')  // הסרת פיסוק נפוץ
    .replace(/\s+/g, ' ');
}

// בריחה מ-HTML למניעת הזרקה בעת רינדור טקסט משתמש
export function escapeHtml(s) {
  return (s || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// בורר מיכל האפליקציה
export const appEl = () => document.getElementById('app');

// בניית אלמנט מהיר
export function el(tag, attrs = {}, html = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else node.setAttribute(k, v);
  }
  if (html) node.innerHTML = html;
  return node;
}
