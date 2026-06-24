// רכיבים משותפים למצבי הלימוד
import { escapeHtml } from '../utils.js';

// כותרת מסך לימוד: כפתור חזרה, שם הסט והמצב, סרגל התקדמות
export function studyHeader(set, modeLabel, current, total) {
  const pct = total ? Math.round((current / total) * 100) : 0;
  return `
    <div class="study-head">
      <a class="btn link back" href="#/set/${set.id}">✕ סיום</a>
      <div class="study-title">
        <strong>${escapeHtml(set.title)}</strong>
        <span class="muted small">${modeLabel} · ${current}/${total}</span>
      </div>
    </div>
    <div class="progress"><div class="progress-bar" style="width:${pct}%"></div></div>
  `;
}

// מסך סיכום בסוף מצב לימוד
export function resultScreen(set, { title, lines = [], primary }) {
  return `
    <section class="view study">
      <div class="result-card">
        <div class="result-emoji">🎉</div>
        <h2>${escapeHtml(title)}</h2>
        ${lines.map((l) => `<p class="result-line">${l}</p>`).join('')}
        <div class="result-actions">
          ${primary
            ? `<button class="btn primary" id="resultPrimary">${escapeHtml(primary)}</button>`
            : ''}
          <a class="btn ghost" href="#/set/${set.id}">חזרה לסט</a>
          <a class="btn link" href="#/">לספרייה</a>
        </div>
      </div>
    </section>
  `;
}
