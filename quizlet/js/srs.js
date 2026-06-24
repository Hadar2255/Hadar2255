// מנוע חזרה מרווחת (Spaced Repetition) מבוסס אלגוריתם SM-2
// כל כרטיס שומר מצב למידה: מספר חזרות, מקדם קלות, מרווח (ימים) ותאריך יעד.

// תאריך היום במחרוזת YYYY-MM-DD (לפי אזור הזמן המקומי)
export function todayStr() {
  const d = new Date();
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 10);
}

// הוספת ימים למחרוזת תאריך, מחזיר מחרוזת YYYY-MM-DD
export function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// מצב SRS התחלתי לכרטיס חדש — מועד לחזרה כבר היום
export function freshSrs() {
  return {
    repetitions: 0,
    easeFactor: 2.5,
    interval: 0,
    dueDate: todayStr(),
  };
}

// האם הכרטיס מועד לחזרה (תאריך היעד הגיע או עבר)
export function isDue(srs) {
  if (!srs || !srs.dueDate) return true;
  return srs.dueDate <= todayStr();
}

// מיפוי כפתורי הדירוג בעברית לערך איכות (quality) של SM-2
export const RATINGS = [
  { key: 'again', label: 'שוב', quality: 0, hint: 'לא זכרתי' },
  { key: 'hard',  label: 'קשה', quality: 3, hint: 'בקושי' },
  { key: 'good',  label: 'טוב', quality: 4, hint: 'זכרתי' },
  { key: 'easy',  label: 'קל',  quality: 5, hint: 'קל מאוד' },
];

// חישוב מצב SRS חדש לפי איכות הזיכרון (0–5) — אלגוריתם SM-2
export function review(srs, quality) {
  let { repetitions = 0, easeFactor = 2.5, interval = 0 } = srs || {};

  if (quality < 3) {
    // נכשל — מתחילים מחדש, חוזרים מחר
    repetitions = 0;
    interval = 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) interval = 1;
    else if (repetitions === 2) interval = 6;
    else interval = Math.round(interval * easeFactor);
  }

  // עדכון מקדם הקלות
  easeFactor = easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  if (easeFactor < 1.3) easeFactor = 1.3;
  easeFactor = Math.round(easeFactor * 100) / 100;

  return {
    repetitions,
    easeFactor,
    interval,
    dueDate: addDays(todayStr(), interval),
  };
}

// טקסט ידידותי לתיאור המרווח הבא (להצגה על הכפתורים)
export function nextIntervalLabel(srs, quality) {
  const next = review(srs, quality);
  if (next.interval <= 1) return 'מחר';
  if (next.interval < 30) return `בעוד ${next.interval} ימים`;
  if (next.interval < 365) return `בעוד ${Math.round(next.interval / 30)} חודשים`;
  return `בעוד ${(next.interval / 365).toFixed(1)} שנים`;
}
