import * as XLSX from 'xlsx-js-style';
import ExcelJS from 'exceljs';

/** ຫົວເອກະສານຕາມປະເພດ (ລາວ / ອັງກິດ) — ແບບຟອມເລີ່ມຕົ້ນຂອງເອກະສານໃໝ່ */
const TITLES: Record<number, [string, string]> = {
  1: ['ໃບສະເໜີລາຄາ', 'QUOTATION'],
  2: ['ໃບສະເໜີລາຄາປະມູນ', 'BID / TENDER'],
  3: ['ໃບເກັບເງິນ', 'INVOICE'],
  4: ['ໃບສັ່ງຊື້ສິນຄ້າ', 'PURCHASE ORDER'],
  9: ['ເອກະສານ', 'DOCUMENT'],
};

const FONT = 'NotoSerifLao';
const ITEM_ROWS = 10;
const thin = { style: 'thin', color: { rgb: '9FB0BF' } };
const box = { top: thin, bottom: thin, left: thin, right: thin };
const font = (extra: Record<string, unknown> = {}) => ({ name: FONT, sz: 11, ...extra });

type Cell = { v?: string | number; f?: string; s?: Record<string, unknown>; z?: string; t?: string };

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** ຄວາມກວ້າງຖັນ A–F (ຕົວອັກສອນ) — ໃຊ້ທັງຕັ້ງຖັນ ແລະ ວາງໂລໂກຊິດຂວາ */
const COLUMN_CHARS = [6, 42, 10, 11, 15, 18];
/** ຕົວອັກສອນ → px ຄື Excel (ຟອນມາດຕະຖານ 7px) */
const columnPx = (chars: number) => Math.round(chars * 7 + 5);

/** ໂລໂກຂອງບໍລິສັດ ເປັນ PNG ທີ່ຫຍໍ້ໃຫ້ພໍດີມຸມຂວາເທິງຂອງເອກະສານ */
export type TemplateLogo = { dataUrl: string; width: number; height: number };
const LOGO_BOX = { width: 150, height: 70 };
const EMU_PER_PX = 9525;

const loadLogo = async (url: string): Promise<TemplateLogo | null> => {
  const res = await fetch(url);
  const blob = res.ok ? await res.blob() : null;
  if (!blob?.type.startsWith('image/')) return null;
  // blob URL (ບໍ່ແມ່ນ URL ຂອງ server ໂດຍກົງ) — canvas ບໍ່ຖືກລັອກ, ອ່ານເປັນ PNG ໄດ້
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) return null;
    const scale = Math.min(1, LOGO_BOX.width / img.naturalWidth, LOGO_BOX.height / img.naturalHeight);
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    // ຄວາມລະອຽດ 2 ເທົ່າ — ຄົມຕອນພິມ, ແຕ່ໄຟລ໌ບໍ່ໃຫຍ່ຄືຮູບຕົ້ນສະບັບ
    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { dataUrl: canvas.toDataURL('image/png'), width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};
const logos = new Map<string, Promise<TemplateLogo | null>>();
/** ໂຫຼດໂລໂກຄັ້ງດຽວຕໍ່ URL; ບໍ່ມີ / ໂຫຼດບໍ່ໄດ້ = null (ແບບຟອມບໍ່ມີໂລໂກ — ບໍ່ຖືວ່າຜິດພາດ) */
export const templateLogo = (url: string | null | undefined): Promise<TemplateLogo | null> => {
  if (!url) return Promise.resolve(null);
  let pending = logos.get(url);
  if (!pending) {
    pending = loadLogo(url).catch(() => {
      logos.delete(url);
      return null;
    });
    logos.set(url, pending);
  }
  return pending;
};

/** ວາງໂລໂກຊິດຂວາຂອງຖັນ F ຢູ່ແຖວຫົວບໍລິສັດ (xlsx-js-style ຂຽນຮູບບໍ່ໄດ້ → ເປີດໄຟລ໌ດ້ວຍ ExcelJS ແລ້ວເພີ່ມ) */
const withLogo = async (data: ArrayBuffer, logo: TemplateLogo): Promise<ArrayBuffer> => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(data);
  const sheet = book.worksheets[0];
  if (!sheet) return data;
  const widths = COLUMN_CHARS.map(columnPx);
  let col = widths.length - 1;
  let offset = widths[col] - logo.width - 4;
  while (offset < 0 && col > 0) {
    col -= 1;
    offset += widths[col];
  }
  const image = book.addImage({ base64: logo.dataUrl, extension: 'png' });
  sheet.addImage(image, {
    // ExcelJS ຮັບ native* (EMU) ໄດ້ ແຕ່ type ປະກາດແຕ່ col / row
    tl: { nativeCol: col, nativeColOff: Math.round(Math.max(0, offset) * EMU_PER_PX), nativeRow: 0, nativeRowOff: 4 * EMU_PER_PX } as unknown as { col: number; row: number },
    ext: { width: logo.width, height: logo.height },
    editAs: 'oneCell',
  });
  return book.xlsx.writeBuffer() as Promise<ArrayBuffer>;
};

/**
 * ແບບຟອມເລີ່ມຕົ້ນ (.xlsx) ຂອງເອກະສານໃໝ່: ຫົວບໍລິສັດ, ຊື່ເອກະສານ, ເຖິງ / ເລກທີ / ວັນທີ, ຕາຕະລາງ 10 ແຖວ
 * (ລວມເງິນ = ຈຳນວນ × ລາຄາ, ແຖວທີ່ບໍ່ໄດ້ຂຽນ = ວ່າງ) ແລະ ຍອດລວມ. ເປັນແຕ່ຈຸດເລີ່ມ — ຜູ້ໃຊ້ປ່ຽນ / ລຶບໄດ້ໝົດ ຫຼື ນຳເຂົ້າໄຟລ໌ຂອງຕົນແທນ
 */
export const quoteTemplate = async (opts: {
  docType: number;
  company?: { name?: string | null; address?: string | null; phones?: string | null };
  date: string;
  /** ໂລໂກບໍລິສັດ (ມຸມຂວາເທິງ) — null = ບໍ່ມີ */
  logo?: TemplateLogo | null;
}): Promise<Blob> => {
  const [la, en] = TITLES[opts.docType] ?? TITLES[1];
  const cells: Record<string, Cell> = {};
  const put = (ref: string, cell: Cell) => {
    cells[ref] = { t: cell.f ? 'n' : typeof cell.v === 'number' ? 'n' : 's', ...cell };
  };
  const merges: XLSX.Range[] = [];
  const merge = (a: string, b: string) => merges.push(XLSX.utils.decode_range(`${a}:${b}`));

  put('A1', { v: opts.company?.name || ' ', s: { font: font({ sz: 15, bold: true, color: { rgb: '14314D' } }) } });
  merge('A1', 'F1');
  put('A2', { v: opts.company?.address || ' ', s: { font: font({ sz: 10, color: { rgb: '5B6F80' } }) } });
  merge('A2', 'F2');
  put('A3', { v: opts.company?.phones || ' ', s: { font: font({ sz: 10, color: { rgb: '5B6F80' } }) } });
  merge('A3', 'F3');

  const center = { horizontal: 'center', vertical: 'center' };
  put('A5', { v: la, s: { font: font({ sz: 16, bold: true, color: { rgb: '14314D' } }), alignment: center } });
  merge('A5', 'F5');
  put('A6', { v: en, s: { font: font({ sz: 11, color: { rgb: '7B8A97' } }), alignment: center } });
  merge('A6', 'F6');

  const label = { font: font({ bold: true, color: { rgb: '35506A' } }) };
  put('A8', { v: 'ເຖິງ (To):', s: label });
  put('B8', { v: '', s: { font: font() } });
  put('E8', { v: 'ເລກທີ (No.):', s: label });
  put('A9', { v: 'ຜູ້ຕິດຕໍ່ (Attn):', s: label });
  put('E9', { v: 'ວັນທີ (Date):', s: label });
  put('F9', { v: opts.date, s: { font: font() } });

  const head = ['ລ/ດ', 'ລາຍການ (Description)', 'ຈຳນວນ', 'ຫົວໜ່ວຍ', 'ລາຄາ/ໜ່ວຍ', 'ລວມເງິນ'];
  const headStyle = { font: font({ bold: true, color: { rgb: '14314D' } }), fill: { fgColor: { rgb: 'E8F1F8' } }, alignment: center, border: box };
  head.forEach((text, i) => put(`${'ABCDEF'[i]}11`, { v: text, s: headStyle }));
  const money = '#,##0';
  const right = { horizontal: 'right', vertical: 'center' };
  for (let i = 0; i < ITEM_ROWS; i += 1) {
    const r = 12 + i;
    put(`A${r}`, { v: i + 1, s: { font: font(), alignment: center, border: box } });
    put(`B${r}`, { v: '', s: { font: font(), border: box } });
    put(`C${r}`, { v: '', s: { font: font(), alignment: center, border: box } });
    put(`D${r}`, { v: '', s: { font: font(), alignment: center, border: box } });
    put(`E${r}`, { v: '', z: money, s: { font: font(), alignment: right, border: box, numFmt: money } });
    // ແຖວທີ່ຍັງບໍ່ໄດ້ຂຽນ = ວ່າງ. ຕາຕະລາງຄິດໄລ່ທຸກທາງຂອງ IF ແລະ ຊ່ອງວ່າງ × ຊ່ອງວ່າງ = #VALUE! → ຄູນຜ່ານ SUM (ຊ່ອງວ່າງ = 0)
    const product = `SUM(C${r})*SUM(E${r})`;
    put(`F${r}`, { f: `IF(${product}=0,"",${product})`, z: money, s: { font: font(), alignment: right, border: box, numFmt: money } });
  }
  const totalRow = 12 + ITEM_ROWS;
  put(`A${totalRow}`, { v: 'ລວມທັງໝົດ (Total)', s: { font: font({ bold: true }), alignment: { horizontal: 'right' }, border: box } });
  merge(`A${totalRow}`, `E${totalRow}`);
  put(`F${totalRow}`, {
    f: `SUM(F12:F${totalRow - 1})`, z: money,
    s: { font: font({ bold: true }), fill: { fgColor: { rgb: 'F6F8FA' } }, alignment: right, border: box, numFmt: money },
  });

  put(`A${totalRow + 2}`, { v: 'ເງື່ອນໄຂ / ໝາຍເຫດ:', s: label });
  put(`B${totalRow + 6}`, { v: 'ຜູ້ສະເໜີ (Proposed by)', s: { font: font({ bold: true }), alignment: center } });
  put(`E${totalRow + 6}`, { v: 'ລູກຄ້າ (Accepted by)', s: { font: font({ bold: true }), alignment: center } });
  merge(`E${totalRow + 6}`, `F${totalRow + 6}`);

  const ws: XLSX.WorkSheet = { ...cells } as XLSX.WorkSheet;
  ws['!ref'] = `A1:F${totalRow + 6}`;
  ws['!merges'] = merges;
  ws['!cols'] = COLUMN_CHARS.map((wch) => ({ wch }));
  // ທຸກແຖວຕ້ອງມີຄວາມສູງ — ແຖວທີ່ວ່າງ ({}) ຖືກອ່ານເປັນ NaN ແລ້ວຕາຕະລາງບໍ່ສະແດງແຖວຕໍ່ຈາກນັ້ນ
  ws['!rows'] = Array.from({ length: totalRow + 6 }, (_, i) => ({ hpt: i === 0 ? 24 : i === 4 ? 26 : 20 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const data = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Blob([opts.logo ? await withLogo(data, opts.logo) : data], { type: XLSX_MIME });
};
