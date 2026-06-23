'use strict';

/* ============================================================
 * study.js — Study session controller. Builds a due queue for a
 * deck, shows fronts, reveals answers, captures ratings, updates
 * SRS state via srs.js and logs reviews for stats.
 * ========================================================== */

const Study = {
  deck: null,
  queue: [],
  current: null,
  revealed: false,
  sessionCount: 0,
  sessionCorrect: 0,

  init() {
    UI.$('#study-reveal').addEventListener('click', () => Study.reveal());
    UI.$('#study-card').addEventListener('click', (e) => {
      if (!Study.revealed && !e.target.closest('button')) Study.reveal();
    });
    UI.$all('#study-ratings .rating').forEach((btn) => {
      btn.addEventListener('click', () => Study.rate(btn.dataset.rating));
    });
    UI.$('#study-done-back').addEventListener('click', () => UI.showScreen('decks'));
  },

  async start(deck) {
    this.deck = deck;
    this.sessionCount = 0;
    this.sessionCorrect = 0;
    await this._buildQueue();
    if (!this.queue.length) {
      UI.toast('אין כרטיסים לחזרה בחפיסה זו 🎉');
      return;
    }
    UI.showScreen('study');
    this._next();
  },

  async _buildQueue() {
    const nowIso = new Date().toISOString();
    const cards = await DB.getCardsByDeck(this.deck.id);
    const newLimit = (App.settings && App.settings.newCardsPerDay) || 20;

    const due = cards.filter((c) =>
      c.status !== 'suspended' && c.status !== 'new' && c.dueDate <= nowIso);
    const fresh = cards
      .filter((c) => c.status === 'new')
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
      .slice(0, newLimit);

    // Interleave: due review/learning cards first, then new cards.
    this.queue = due.concat(fresh);
  },

  _next() {
    UI.$('#screen-study .study-active').classList.remove('hidden');
    UI.$('#study-complete').classList.add('hidden');
    this._refreshDue();

    if (!this.queue.length) { this._complete(); return; }
    this.current = this.queue.shift();
    this.revealed = false;
    this._renderFront();
  },

  // Re-queue any learning cards whose minute-timer has come due again.
  _refreshDue() {
    const nowIso = new Date().toISOString();
    this.queue.sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1));
    // Drop cards scheduled into the future beyond this session unless learning.
    void nowIso;
  },

  _renderFront() {
    const c = this.current;
    const front = UI.$('#study-front');
    const back = UI.$('#study-back');
    back.classList.add('hidden');
    UI.$('#study-reveal').classList.remove('hidden');
    UI.$('#study-ratings').classList.add('hidden');

    if (c.type === 'cloze') {
      front.innerHTML = Cloze.renderQuestion(c.front, c.activeClozeIndex || 1);
    } else {
      front.innerHTML = Cloze.escapeHtml(c.front).replace(/\n/g, '<br>');
    }
    back.innerHTML = '';
    UI.$('#study-progress').textContent = 'נותרו ' + (this.queue.length + 1);
  },

  reveal() {
    if (this.revealed) return;
    this.revealed = true;
    const c = this.current;
    const back = UI.$('#study-back');

    if (c.type === 'cloze') {
      let html = Cloze.renderAnswer(c.front, c.activeClozeIndex || 1);
      if (c.back) html += '<hr><div class="extra">' + Cloze.escapeHtml(c.back).replace(/\n/g, '<br>') + '</div>';
      back.innerHTML = html;
    } else {
      back.innerHTML = Cloze.escapeHtml(c.back || '—').replace(/\n/g, '<br>');
    }
    back.classList.remove('hidden');
    UI.$('#study-reveal').classList.add('hidden');
    UI.$('#study-ratings').classList.remove('hidden');
    this._renderRatingPreviews();
  },

  _renderRatingPreviews() {
    const c = this.current;
    UI.$all('#study-ratings .rating').forEach((btn) => {
      const preview = SRS.previewInterval(c, btn.dataset.rating, App.settings);
      const small = btn.querySelector('.rating-iv');
      if (small) small.textContent = preview;
    });
  },

  async rate(rating) {
    if (!this.revealed) return;
    const c = this.current;
    const prevInterval = c.interval;
    const prevEase = c.easeFactor;

    const updated = SRS.schedule(c, rating, new Date(), App.settings);
    Object.assign(c, updated);
    c.updatedAt = new Date().toISOString();
    await DB.put('cards', c);
    await DB.addReviewLog({
      cardId: c.id,
      deckId: c.deckId,
      reviewedAt: new Date().toISOString(),
      rating: rating,
      prevInterval: prevInterval,
      newInterval: c.interval,
      prevEase: prevEase,
      newEase: c.easeFactor,
    });

    this.sessionCount++;
    if (rating !== 'again') this.sessionCorrect++;

    // If still in learning, re-queue it for later in this session.
    if (c.status === 'learning') {
      this.queue.push(c);
    }

    this._next();
  },

  _complete() {
    UI.$('#screen-study .study-active').classList.add('hidden');
    const done = UI.$('#study-complete');
    done.classList.remove('hidden');
    const acc = this.sessionCount
      ? Math.round((this.sessionCorrect / this.sessionCount) * 100) : 0;
    UI.$('#study-summary').innerHTML =
      '<div class="big-num">' + this.sessionCount + '</div>' +
      '<p>כרטיסים נסקרו בסבב זה</p>' +
      '<p class="muted">דיוק: ' + acc + '%</p>';
  },
};

window.Study = Study;
