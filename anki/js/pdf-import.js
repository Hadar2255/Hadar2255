'use strict';

/* ============================================================
 * pdf-import.js — Load a PDF with the vendored pdf.js and turn it
 * into a structured { pages: [ { lines: [ {text, fontSize, x} ] } ] }
 * shape consumed by heuristics.js. Detects scanned/empty PDFs and
 * attempts a basic two-column split.
 * ========================================================== */

// Vendored worker — must stay local for the offline guarantee.
if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.js';
}

const Y_TOLERANCE = 3; // px tolerance for grouping items onto one line
const MIN_ITEMS_PER_PAGE = 5; // below this average ⇒ probably scanned

async function extractStructured(arrayBuffer, onProgress) {
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pages = [];
  let totalItems = 0;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    totalItems += content.items.length;

    const items = content.items
      .filter((it) => it.str && it.str.trim())
      .map((it) => {
        const tr = it.transform;
        return {
          str: it.str,
          x: tr[4],
          y: tr[5],
          fontSize: Math.hypot(tr[0], tr[1]) || it.height || 12,
        };
      });

    const lines = _itemsToLines(items, viewport.width);
    pages.push({ lines });
    if (onProgress) onProgress(p, pdf.numPages);
  }

  const avgItems = totalItems / Math.max(1, pdf.numPages);
  return {
    pages,
    numPages: pdf.numPages,
    isLikelyScanned: avgItems < MIN_ITEMS_PER_PAGE,
  };
}

/*
 * Group text items into reading-ordered lines. If a clear vertical
 * whitespace gap splits the page roughly in half, process the two
 * columns as separate streams (basic multi-column handling).
 */
function _itemsToLines(items, pageWidth) {
  if (!items.length) return [];

  const columns = _detectColumns(items, pageWidth);
  const lines = [];
  for (const colItems of columns) {
    _appendLinesForColumn(colItems, lines);
  }
  return lines;
}

function _detectColumns(items, pageWidth) {
  // Heuristic: if a vertical band around the page centre is empty of
  // text item starts, treat the page as two columns.
  const mid = pageWidth / 2;
  const band = pageWidth * 0.06;
  let crossing = 0;
  for (const it of items) {
    if (it.x < mid + band && it.x + 0 > mid - band) crossing++;
  }
  const leftCount = items.filter((it) => it.x < mid).length;
  const rightCount = items.length - leftCount;
  const balanced = leftCount > items.length * 0.2 && rightCount > items.length * 0.2;
  if (balanced && crossing < items.length * 0.05) {
    return [items.filter((it) => it.x < mid), items.filter((it) => it.x >= mid)];
  }
  return [items];
}

function _appendLinesForColumn(items, lines) {
  // Sort top-to-bottom (PDF y grows upward, so descending y = downward).
  const sorted = items.slice().sort((a, b) => b.y - a.y);
  let current = null;
  for (const it of sorted) {
    if (current && Math.abs(it.y - current.y) <= Y_TOLERANCE) {
      current.items.push(it);
    } else {
      if (current) lines.push(_finalizeLine(current));
      current = { y: it.y, items: [it] };
    }
  }
  if (current) lines.push(_finalizeLine(current));
}

function _finalizeLine(line) {
  // Reconstruct reading order. Hebrew/RTL still sorts left→right by x;
  // the extracted string order from pdf.js already encodes visual order
  // per item, so x-sort of items gives the correct on-page sequence.
  const ordered = line.items.slice().sort((a, b) => a.x - b.x);
  const text = ordered.map((i) => i.str).join('').replace(/\s+/g, ' ').trim();
  const sizes = ordered.map((i) => i.fontSize).sort((a, b) => a - b);
  const median = sizes[Math.floor(sizes.length / 2)];
  return { text, fontSize: median, x: ordered[0].x };
}

window.PdfImport = { extractStructured };
