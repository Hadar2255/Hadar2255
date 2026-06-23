'use strict';

/* ============================================================
 * stats.js — Compute and render study statistics from the
 * reviewLog and cards stores.
 * ========================================================== */

const Stats = {
  async render() {
    const host = UI.$('#stats-body');
    host.innerHTML = '<div class="spinner"></div>';

    const log = await DB.getAllReviewLog();
    const cards = await DB.getAllCards();
    const decks = await DB.getAllDecks();

    const todayKey = Stats._dayKey(new Date());
    const studiedToday = log.filter((r) => Stats._dayKey(new Date(r.reviewedAt)) === todayKey).length;
    const studiedTotal = log.length;
    const streak = Stats._streak(log);
    const retention = Stats._retention(log);

    host.innerHTML = '';

    // Top metric cards
    const grid = UI.el('div', { class: 'stats-grid' });
    grid.appendChild(Stats._metric(studiedToday, 'נסקרו היום'));
    grid.appendChild(Stats._metric(streak + ' 🔥', 'רצף ימים'));
    grid.appendChild(Stats._metric(studiedTotal, 'סה״כ סקירות'));
    grid.appendChild(Stats._metric(retention + '%', 'אחוז זכירה'));
    host.appendChild(grid);

    // 14-day bar chart
    host.appendChild(UI.el('h3', { text: 'פעילות ב-14 הימים האחרונים' }));
    host.appendChild(Stats._barChart(log, 14));

    // Per-deck breakdown
    host.appendChild(UI.el('h3', { text: 'פירוט לפי חפיסה' }));
    host.appendChild(await Stats._deckTable(decks, cards));

    // Backup reminder
    host.appendChild(UI.el('div', { class: 'backup-hint', html:
      '💾 מומלץ לייצא גיבוי מדי פעם ממסך הייצוא — כך לא תאבד כרטיסים.' }));
  },

  _metric(value, label) {
    return UI.el('div', { class: 'metric' }, [
      UI.el('div', { class: 'metric-value', text: String(value) }),
      UI.el('div', { class: 'metric-label', text: label }),
    ]);
  },

  _dayKey(date) {
    return date.getFullYear() + '-' + (date.getMonth() + 1) + '-' + date.getDate();
  },

  _streak(log) {
    if (!log.length) return 0;
    const days = new Set(log.map((r) => Stats._dayKey(new Date(r.reviewedAt))));
    let streak = 0;
    const cursor = new Date();
    // If nothing today, allow the streak to start from yesterday.
    if (!days.has(Stats._dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (days.has(Stats._dayKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  },

  _retention(log) {
    // Among reviews of already-graduated cards (prevInterval > 0),
    // share that were not "again".
    const mature = log.filter((r) => r.prevInterval > 0);
    if (!mature.length) return 0;
    const good = mature.filter((r) => r.rating !== 'again').length;
    return Math.round((good / mature.length) * 100);
  },

  _barChart(log, days) {
    const buckets = [];
    const counts = new Map();
    for (const r of log) {
      const k = Stats._dayKey(new Date(r.reviewedAt));
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    let max = 1;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const k = Stats._dayKey(d);
      const n = counts.get(k) || 0;
      max = Math.max(max, n);
      buckets.push({ label: d.getDate() + '/' + (d.getMonth() + 1), n: n });
    }
    const chart = UI.el('div', { class: 'bar-chart' });
    for (const b of buckets) {
      const col = UI.el('div', { class: 'bar-col' });
      const bar = UI.el('div', { class: 'bar', title: b.n + ' סקירות' });
      bar.style.height = Math.round((b.n / max) * 100) + '%';
      if (b.n === 0) bar.classList.add('empty');
      col.appendChild(UI.el('div', { class: 'bar-num', text: b.n ? String(b.n) : '' }));
      col.appendChild(bar);
      col.appendChild(UI.el('div', { class: 'bar-label', text: b.label }));
      chart.appendChild(col);
    }
    return chart;
  },

  async _deckTable(decks, cards) {
    const nowIso = new Date().toISOString();
    const table = UI.el('table', { class: 'deck-table' });
    const thead = UI.el('tr', {}, [
      UI.el('th', { text: 'חפיסה' }),
      UI.el('th', { text: 'סה״כ' }),
      UI.el('th', { text: 'לחזרה' }),
      UI.el('th', { text: 'חדשים' }),
    ]);
    table.appendChild(thead);
    if (!decks.length) {
      table.appendChild(UI.el('tr', {}, [UI.el('td', { colspan: '4', text: 'אין נתונים', class: 'muted' })]));
      return table;
    }
    for (const deck of decks) {
      const dc = cards.filter((c) => c.deckId === deck.id);
      const due = dc.filter((c) => c.status !== 'suspended' && c.status !== 'new' && c.dueDate <= nowIso).length;
      const fresh = dc.filter((c) => c.status === 'new').length;
      table.appendChild(UI.el('tr', {}, [
        UI.el('td', { text: deck.name }),
        UI.el('td', { text: String(dc.length) }),
        UI.el('td', { text: String(due) }),
        UI.el('td', { text: String(fresh) }),
      ]));
    }
    return table;
  },
};

window.Stats = Stats;
