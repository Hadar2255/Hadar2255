// נקודת הכניסה — אתחול, ניווט וחיבור התצוגות
import { createRouter } from './router.js';
import { loadState } from './storage.js';
import { renderLibrary } from './views/library.js';
import { renderSetView } from './views/setview.js';
import { renderEditor } from './views/editor.js';
import { renderFlashcards } from './views/flashcards.js';
import { renderLearn } from './views/learn.js';
import { renderWrite } from './views/write.js';
import { renderMatch } from './views/match.js';
import { renderReview } from './views/review.js';

// טעינת מצב התחלתי (כולל סטי הדוגמה בהפעלה ראשונה)
loadState();

// מצב כהה — נשמר בין ביקורים
const THEME_KEY = 'quizlet_he_theme';
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const btn = document.getElementById('themeToggle');
  if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
}
function initTheme() {
  const saved = localStorage.getItem(THEME_KEY) || 'light';
  applyTheme(saved);
  document.getElementById('themeToggle')?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  });
}

// מסלולי הניווט
const routes = [
  { path: '/', view: renderLibrary },
  { path: '/set/:id', view: renderSetView },
  { path: '/edit/:id', view: renderEditor },
  { path: '/study/flashcards/:id', view: renderFlashcards },
  { path: '/study/learn/:id', view: renderLearn },
  { path: '/study/write/:id', view: renderWrite },
  { path: '/study/match/:id', view: renderMatch },
  { path: '/review/:id', view: renderReview },
  { path: '/review', view: renderReview },
];

initTheme();
const router = createRouter(routes);
router.start();
