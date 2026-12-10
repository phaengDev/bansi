import type { WorkbookInstance } from '@fortune-sheet/react';
import type { Cell } from '@fortune-sheet/core';
import { printElementByFrame } from '../../utils/Print';

/** ຂະໜາດເລີ່ມຕົ້ນຂອງ FortuneSheet (px) */
const DEFAULT_COL = 73;
const DEFAULT_ROW = 19;
/** ພື້ນທີ່ພິມຂອງ A4 ທີ່ 96 dpi, ຂອບ 10 mm — ຕັ້ງ 190 mm, ນອນ 277 mm */
const MARGIN_MM = 10;
const mmToPx = (mm: number) => Math.floor((mm / 25.4) * 96);
const PORTRAIT_PX = mmToPx(210 - 2 * MARGIN_MM);
const LANDSCAPE_PX = mmToPx(297 - 2 * MARGIN_MM);

type BorderItem = { rangeType?: string; borderType?: string; range?: { row: number[]; column: number[] }[]; value?: { row_index: number; col_index: number } };
/** ຕົວໜັງສືແບບ rich text (ct.t = 'inlineStr'): ແຕ່ລະທ່ອນມີຮູບແບບຂອງມັນ */
type TextRun = { v?: string; bl?: number; it?: number; fc?: string; fs?: number; cl?: number; un?: number };

const runsOf = (cell: Cell | null | undefined): TextRun[] =>
  cell?.ct?.t === 'inlineStr' && Array.isArray(cell.ct.s) ? (cell.ct.s as TextRun[]) : [];

const filled = (cell: Cell | null | undefined) => !!cell && (
  (cell.v !== undefined && cell.v !== null && cell.v !== '')
  || (cell.m !== undefined && cell.m !== null && cell.m !== '')
  || runsOf(cell).some((run) => !!run.v)
  || !!cell.bg || !!cell.f
);

/** HTML ຂອງ FortuneSheet ໃສ່ແຕ່ `m` — ຊ່ອງ rich text (ຫົວບໍລິສັດ, ຫົວຖັນ, ຂໍ້ຄວາມທີ່ພິມໃນຊ່ອງມີຮູບແບບ) ຈຶ່ງອອກມາເປົ່າ */
const fillText = (td: HTMLElement, cell: Cell) => {
  if (td.textContent) return;
  const runs = runsOf(cell);
  if (!runs.length) {
    if (typeof cell.v === 'string' && cell.v) td.textContent = cell.v;
    return;
  }
  for (const run of runs) {
    (run.v ?? '').split(/\r?\n/).forEach((part, i) => {
      if (i > 0) td.appendChild(document.createElement('br'));
      if (!part) return;
      const span = document.createElement('span');
      span.textContent = part;
      if (run.bl === 1) span.style.fontWeight = 'bold';
      if (run.it === 1) span.style.fontStyle = 'italic';
      if (run.fc) span.style.color = run.fc;
      if (run.fs) span.style.fontSize = `${run.fs}pt`;
      const lines = [run.un === 1 && 'underline', run.cl === 1 && 'line-through'].filter(Boolean).join(' ');
      if (lines) span.style.textDecoration = lines;
      td.appendChild(span);
    });
  }
};

/** ຂອບເຂດທີ່ມີເນື້ອໃນ (ຄ່າ, ສີພື້ນ, ຂອບ, ຊ່ອງລວມ) — ບໍ່ພິມແຖວ / ຖັນເປົ່າທີ່ເຫຼືອ; null = ບໍ່ມີຫຍັງໃຫ້ພິມ */
const usedRange = (data: (Cell | null)[][], borders: BorderItem[]) => {
  let lastR = -1;
  let lastC = -1;
  const take = (r: number, c: number) => {
    lastR = Math.max(lastR, r);
    lastC = Math.max(lastC, c);
  };
  data.forEach((row, r) => row?.forEach((cell, c) => {
    if (filled(cell)) take(r, c);
    if (cell?.mc && cell.mc.rs !== undefined) take(r + (cell.mc.rs ?? 1) - 1, c + (cell.mc.cs ?? 1) - 1);
  }));
  for (const b of borders) {
    if (b.borderType === 'border-none') continue;
    if (b.rangeType === 'cell' && b.value) take(b.value.row_index, b.value.col_index);
    for (const range of b.range ?? []) take(Math.max(...range.row), Math.max(...range.column));
  }
  return lastR < 0 || lastC < 0 ? null : { lastR, lastC };
};

const VERTICAL: Record<number, string> = { 0: 'middle', 1: 'top', 2: 'bottom' };

/**
 * ພິມເນື້ອໃນຂອງແຜ່ນທີ່ເປີດຢູ່ (ຄືໜ້າຈໍ ແຕ່ບໍ່ມີເສັ້ນຕາຕະລາງ — ພິມແຕ່ຂອບທີ່ຕີໄວ້, ຄື Excel). ໃຊ້ HTML ຂອງ FortuneSheet
 * (ລວມຊ່ອງ, ຂອບ, ຄວາມກວ້າງຖັນ, ຕົວໜັງສື) ແລ້ວເຕີມສິ່ງທີ່ມັນບໍ່ໃສ່: rich text, ສີພື້ນ, ຈັດແນວຕັ້ງ, ຕັດແຖວ, ຟອນ.
 * A4 — ກວ້າງເກີນໜ້າຕັ້ງຫຼາຍ = ພິມໜ້ານອນ; ຍັງກວ້າງເກີນ = ຫຍໍ້ໃຫ້ພໍດີຄວາມກວ້າງ. ຄືນ false = ແຜ່ນເປົ່າ
 */
export const printSheet = (api: WorkbookInstance): boolean => {
  const sheet = api.getSheet();
  const data = (sheet.data ?? []) as (Cell | null)[][];
  const borders = (sheet.config?.borderInfo ?? []) as BorderItem[];
  const range = usedRange(data, borders);
  if (!range) return false;
  const { lastR, lastC } = range;
  const html = api.getHtmlByRange([{ row: [0, lastR], column: [0, lastC] }], { id: sheet.id });
  if (!html) return false;

  const box = document.createElement('div');
  box.className = 'crm-print';
  box.innerHTML = html;
  const table = box.querySelector('table');
  if (!table) return false;

  // ຄວາມກວ້າງຖັນ: <col> ແທນ <colgroup width> (ບໍ່ແນ່ນອນໃນ table-layout: fixed)
  table.querySelectorAll('colgroup').forEach((group) => group.remove());
  const widths = Array.from({ length: lastC + 1 }, (_, c) => Number(sheet.config?.columnlen?.[c]) || DEFAULT_COL);
  const cols = document.createElement('colgroup');
  widths.forEach((w) => {
    const col = document.createElement('col');
    col.style.width = `${w}px`;
    cols.appendChild(col);
  });
  table.prepend(cols);
  const total = widths.reduce((sum, w) => sum + w, 0);
  table.style.width = `${total}px`;

  // ແຕ່ລະ <td> ກັບຊ່ອງຂອງມັນ: ຊ່ອງທີ່ຖືກລວມ (ບໍ່ແມ່ນຊ່ອງຫຼັກ) ບໍ່ມີ <td>
  const rows = table.querySelectorAll('tr');
  for (let r = 0; r <= lastR; r += 1) {
    const tr = rows[r];
    if (!tr) break;
    const tds = tr.children;
    let k = 0;
    const height = Number(sheet.config?.rowlen?.[r]) || DEFAULT_ROW;
    for (let c = 0; c <= lastC; c += 1) {
      const cell = data[r]?.[c];
      if (cell?.mc && cell.mc.rs === undefined) continue;
      const td = tds[k] as HTMLElement | undefined;
      k += 1;
      if (!td) break;
      td.style.removeProperty('align-items');
      if (c === 0) td.style.height = `${height}px`;
      if (!cell) continue;
      fillText(td, cell);
      if (cell.bg) td.style.background = cell.bg;
      // ຄືໜ້າຈໍ: FortuneSheet ຖືວ່າບໍ່ໄດ້ຕັ້ງ = ກາງ
      td.style.verticalAlign = VERTICAL[Number(cell.vt ?? 0)] ?? 'middle';
      if (String(cell.tb) === '2') td.style.whiteSpace = 'normal';
      if (typeof cell.ff === 'string' && cell.ff) td.style.fontFamily = `"${cell.ff}", "NotoSerifLao", sans-serif`;
    }
  }

  const landscape = total > PORTRAIT_PX * 1.3;
  const zoom = Math.min(1, (landscape ? LANDSCAPE_PX : PORTRAIT_PX) / total);
  printElementByFrame(box, `
    @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: ${MARGIN_MM}mm; }
    html, body { margin: 0; padding: 0; background: #fff !important; }
    .crm-print { zoom: ${zoom.toFixed(4)}; }
    .crm-print table { border-collapse: collapse; table-layout: fixed; color: #000; font-family: "NotoSerifLao", "Open Sans", sans-serif; font-size: 11pt; }
    .crm-print td {
      padding: 0 3px; overflow: visible; white-space: nowrap; vertical-align: middle; line-height: 1.25;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    .crm-print tr { break-inside: avoid; }
  `);
  return true;
};
