'use strict';

/* ============================================================
 * app.js — Bootstrap, service worker registration, screen
 * navigation, and shared UI helpers (toast, modal, dom).
 * ========================================================== */

const App = {
  settings: null,
};

/* ---- Tiny DOM helpers ---- */
function $(sel, root) { return (root || document).querySelector(sel); }
function $all(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const k in attrs) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'html') node.innerHTML = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k.startsWith('on') && typeof attrs[k] === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
      } else if (attrs[k] != null) {
        node.setAttribute(k, attrs[k]);
      }
    }
  }
  if (children) {
    for (const c of [].concat(children)) {
      if (c == null) continue;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
  }
  return node;
}

/* ---- Toast ---- */
let _toastTimer = null;
function toast(message, kind) {
  const host = $('#toast');
  host.textContent = message;
  host.className = 'toast show' + (kind ? ' ' + kind : '');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { host.className = 'toast'; }, 3200);
}

/* ---- Modal (returns a Promise) ---- */
function modal(opts) {
  return new Promise((resolve) => {
    const overlay = $('#modal');
    const box = $('#modal-box');
    box.innerHTML = '';
    if (opts.title) box.appendChild(el('h3', { text: opts.title }));
    if (opts.body) {
      box.appendChild(typeof opts.body === 'string'
        ? el('p', { text: opts.body }) : opts.body);
    }
    const actions = el('div', { class: 'modal-actions' });
    for (const b of opts.buttons) {
      actions.appendChild(el('button', {
        class: 'btn ' + (b.kind || ''),
        text: b.label,
        onclick: () => { close(); resolve(b.value); },
      }));
    }
    box.appendChild(actions);
    overlay.classList.add('show');
    function close() { overlay.classList.remove('show'); }
  });
}

function confirmDialog(title, body, okLabel) {
  return modal({
    title: title,
    body: body,
    buttons: [
      { label: 'ביטול', value: false, kind: 'ghost' },
      { label: okLabel || 'אישור', value: true, kind: 'primary' },
    ],
  });
}

/* ---- Screen navigation ---- */
function showScreen(name) {
  $all('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
  $all('.navbtn').forEach((b) => b.classList.toggle('active', b.dataset.screen === name));
  if (name === 'decks') Decks.render();
  if (name === 'stats') Stats.render();
}

/* ---- Service worker ---- */
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    reg.update();
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      if (!sw) return;
      sw.addEventListener('statechange', () => {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) {
          _showUpdateBanner();
        }
      });
    });
  }).catch(() => { /* offline-only; ignore */ });
}

function _showUpdateBanner() {
  const banner = $('#update-banner');
  if (banner) banner.classList.add('show');
}

/* ---- Boot ---- */
async function boot() {
  await DB.openDB();
  App.settings = (await DB.loadSettings()) || Object.assign({}, SRS.SRS_DEFAULTS, {
    newCardsPerDay: 20,
  });
  await DB.saveSettings(App.settings);

  // Nav buttons
  $all('.navbtn').forEach((b) => {
    b.addEventListener('click', () => showScreen(b.dataset.screen));
  });
  // Update banner reload
  const ub = $('#update-banner');
  if (ub) ub.addEventListener('click', () => location.reload());

  Import.init();
  ReviewDrafts.init();
  Study.init();
  ExportImport.init();

  showScreen('decks');
  registerSW();
}

document.addEventListener('DOMContentLoaded', boot);

window.App = App;
window.UI = { $, $all, el, toast, modal, confirmDialog, showScreen };
