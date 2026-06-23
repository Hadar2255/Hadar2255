'use strict';

/* ============================================================
 * srs.js — Spaced repetition scheduler (SM-2 derived, Anki-like)
 * Pure functions: no DOM, no DB. Given a card's SRS state and a
 * rating, return the next SRS state. Easily testable in isolation.
 * ========================================================== */

/* Tunable defaults — can be overridden by the settings store. */
const SRS_DEFAULTS = {
  learningStepsMinutes: [1, 10], // steps a new card passes before graduating
  graduatingIntervalDays: 1, // interval on "Good" graduation
  easyGraduatingIntervalDays: 4, // interval on "Easy" graduation from learning
  startingEase: 2.5,
  minEase: 1.3,
  easeDelta: { again: -0.20, hard: -0.15, good: 0, easy: 0.15 },
  hardIntervalFactor: 1.2,
  easyBonus: 1.3,
};

const MS_PER_MIN = 60 * 1000;
const MS_PER_DAY = 24 * 60 * MS_PER_MIN;

function _addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * MS_PER_MIN);
}

function _addDays(date, days) {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

/* Initial SRS fields for a brand-new card. */
function freshCardState(cfg) {
  const c = cfg || SRS_DEFAULTS;
  return {
    status: 'new',
    learningStep: 0,
    interval: 0,
    easeFactor: c.startingEase,
    repetitions: 0,
    lapses: 0,
    dueDate: new Date().toISOString(),
  };
}

/*
 * schedule(card, rating, now, cfg) -> new SRS state object
 * card: { status, learningStep, interval, easeFactor, repetitions, lapses }
 * rating: "again" | "hard" | "good" | "easy"
 */
function schedule(card, rating, now, cfg) {
  const c = Object.assign({}, SRS_DEFAULTS, cfg || {});
  const when = now || new Date();
  if (card.status === 'new' || card.status === 'learning') {
    return _scheduleLearning(card, rating, when, c);
  }
  return _scheduleReview(card, rating, when, c);
}

function _scheduleLearning(card, rating, now, c) {
  const steps = c.learningStepsMinutes;
  const step = card.learningStep == null ? 0 : card.learningStep;

  if (rating === 'easy') {
    return _graduate(card, c.easyGraduatingIntervalDays, now, c);
  }
  if (rating === 'again') {
    return Object.assign({}, card, {
      status: 'learning',
      learningStep: 0,
      interval: 0,
      dueDate: _addMinutes(now, steps[0]).toISOString(),
    });
  }
  if (rating === 'hard') {
    // Repeat the current step.
    return Object.assign({}, card, {
      status: 'learning',
      learningStep: step,
      interval: 0,
      dueDate: _addMinutes(now, steps[step]).toISOString(),
    });
  }
  // "good": advance to next step, or graduate if past the last step.
  const next = step + 1;
  if (next >= steps.length) {
    return _graduate(card, c.graduatingIntervalDays, now, c);
  }
  return Object.assign({}, card, {
    status: 'learning',
    learningStep: next,
    interval: 0,
    dueDate: _addMinutes(now, steps[next]).toISOString(),
  });
}

function _graduate(card, intervalDays, now, c) {
  return Object.assign({}, card, {
    status: 'review',
    learningStep: null,
    interval: intervalDays,
    easeFactor: card.easeFactor || c.startingEase,
    dueDate: _addDays(now, intervalDays).toISOString(),
  });
}

function _scheduleReview(card, rating, now, c) {
  if (rating === 'again') {
    // Lapse: back to learning, ease penalised, interval reset.
    return Object.assign({}, card, {
      status: 'learning',
      learningStep: 0,
      interval: 0,
      easeFactor: Math.max(c.minEase, card.easeFactor + c.easeDelta.again),
      lapses: card.lapses + 1,
      dueDate: _addMinutes(now, c.learningStepsMinutes[0]).toISOString(),
    });
  }

  const newEase = Math.max(c.minEase, card.easeFactor + c.easeDelta[rating]);
  let interval;
  if (rating === 'hard') {
    interval = Math.max(card.interval * c.hardIntervalFactor, card.interval + 1);
  } else if (rating === 'good') {
    interval = card.interval * newEase;
  } else {
    interval = card.interval * newEase * c.easyBonus; // easy
  }
  interval = Math.round(Math.max(interval, card.interval + 1));

  return Object.assign({}, card, {
    status: 'review',
    learningStep: null,
    interval: interval,
    easeFactor: newEase,
    repetitions: card.repetitions + 1,
    dueDate: _addDays(now, interval).toISOString(),
  });
}

/*
 * Human-readable preview of the interval a rating would produce,
 * for the rating buttons (e.g. "1 דק׳", "10 דק׳", "3 ימים").
 */
function previewInterval(card, rating, cfg) {
  const next = schedule(card, rating, new Date(), cfg);
  const diffMs = new Date(next.dueDate).getTime() - Date.now();
  if (next.status === 'learning' || diffMs < MS_PER_DAY) {
    const mins = Math.max(1, Math.round(diffMs / MS_PER_MIN));
    if (mins < 60) return mins + ' דק׳';
    const hrs = Math.round(mins / 60);
    return hrs + ' שע׳';
  }
  const days = Math.max(1, Math.round(diffMs / MS_PER_DAY));
  if (days < 30) return days + ' ימים';
  if (days < 365) return Math.round(days / 30) + ' חוד׳';
  return (days / 365).toFixed(1) + ' שנ׳';
}

window.SRS = {
  SRS_DEFAULTS,
  freshCardState,
  schedule,
  previewInterval,
};
