'use strict';

/* ============================================================
 * import.js — The Import screen: pick a PDF, run extraction +
 * heuristics, then hand the drafts to the review screen.
 * ========================================================== */

const Import = {
  init() {
    const input = UI.$('#pdf-input');
    input.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) Import.handleFile(file);
      input.value = ''; // allow re-picking the same file
    });
  },

  async handleFile(file) {
    const status = UI.$('#import-status');
    status.className = 'import-status working';
    status.innerHTML = '<div class="spinner"></div><p>קורא את הקובץ…</p>';

    try {
      const buffer = await file.arrayBuffer();
      const result = await PdfImport.extractStructured(buffer, (p, total) => {
        status.innerHTML = '<div class="spinner"></div><p>מעבד עמוד ' +
          p + ' מתוך ' + total + '…</p>';
      });

      if (result.isLikelyScanned) {
        status.className = 'import-status error';
        status.innerHTML = '<div class="empty-emoji">🖼️</div>' +
          '<p>נראה שזהו PDF סרוק (תמונה) — לא נמצא טקסט הניתן לחילוץ.</p>' +
          '<p class="muted">הוספת כרטיסים אוטומטית אינה אפשרית עבור קבצים סרוקים. ' +
          'ניתן להוסיף כרטיסים ידנית מתוך מסך החפיסות.</p>';
        return;
      }

      const drafts = Heuristics.generateDrafts(result.pages);
      if (!drafts.length) {
        status.className = 'import-status error';
        status.innerHTML = '<div class="empty-emoji">🤔</div>' +
          '<p>לא הצלחנו לזהות כרטיסים בקובץ הזה.</p>' +
          '<p class="muted">ייתכן שמבנה הקובץ לא מתאים לזיהוי אוטומטי. ' +
          'נסה קובץ אחר או הוסף כרטיסים ידנית.</p>';
        return;
      }

      const baseName = file.name.replace(/\.[^.]+$/, '');
      status.className = 'import-status ok';
      status.innerHTML = '<p>✅ נוצרו ' + drafts.length + ' כרטיסים מתוך ' +
        result.numPages + ' עמודים.</p>';
      ReviewDrafts.open(drafts, baseName);
    } catch (err) {
      status.className = 'import-status error';
      status.innerHTML = '<div class="empty-emoji">⚠️</div>' +
        '<p>אירעה שגיאה בקריאת הקובץ.</p>' +
        '<p class="muted">' + UI.el('span', { text: String(err.message || err) }).textContent + '</p>';
    }
  },
};

window.Import = Import;
