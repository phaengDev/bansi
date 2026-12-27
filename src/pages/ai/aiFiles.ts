/**
 * ໄຟລ໌ທີ່ແນບໃນຊ່ອງຖາມ AI — ກຽມຢູ່ໃນເຄື່ອງກ່ອນສົ່ງ: ຮູບ = ຫຍໍ້ເປັນ JPEG, PDF = ສົ່ງທັງໄຟລ໌,
 * Excel / CSV = ແປງເປັນຂໍ້ຄວາມ (ແຕ່ລະແຖວຂຶ້ນຕົ້ນດ້ວຍເລກແຖວ). ຕົວໄຟລ໌ຢູ່ໃນໜ່ວຍຄວາມຈຳຂອງແທັບນີ້ເທົ່ານັ້ນ —
 * ໂຫຼດໜ້າໃໝ່ = ເຫຼືອແຕ່ຊື່ໃນບົດສົນທະນາ ຕ້ອງແນບໃໝ່. ຂອບເຂດດຽວກັບ api-bansi webAiFiles.ts
 */

export type AiFileKind = 'image' | 'pdf' | 'sheet' | 'text';
export type AiFile = {
  id: string;
  name: string;
  kind: AiFileKind;
  /** ຕາຕະລາງຍາວເກີນ: ອ່ານໄດ້ [ແຖວທີ່ອ່ານ, ແຖວທັງໝົດ] */
  cut?: [number, number];
};

const MB = 1024 * 1024;
const MAX_FILE = 10 * MB;
/** ແນບຕໍ່ຂໍ້ຄວາມ */
export const MAX_ATTACH = 5;
/** ໄຟລ໌ຂອງທັງບົດສົນທະນາທີ່ສົ່ງພ້ອມຄຳຖາມ (server ຮັບ 10 ໄຟລ໌ / 20MB) */
const MAX_SEND = 10;
const MAX_SEND_BYTES = 18 * MB;
/** ຮູບ: ດ້ານຍາວສຸດ (px) — ພໍອ່ານຕົວໜັງສືໃນໃບບິນ */
const IMAGE_SIDE = 2000;
const MAX_ROWS = 2000;
const MAX_CHARS = 120_000;

/** ບັນຊີໄຟລ໌ທີ່ຊ່ອງເລືອກໄຟລ໌ຮັບ */
export const ACCEPT = 'image/*,application/pdf,.pdf,.xlsx,.xlsm,.csv,.tsv,.txt';

/** ອ່ານໄຟລ໌ບໍ່ໄດ້ → ຄຳອະທິບາຍ (lao-dict, {f} = ຊື່ໄຟລ໌) */
export type FileProblem = 'aiFileTooBig' | 'aiFileType' | 'aiFileOldExcel' | 'aiFileImage' | 'aiFileBroken' | 'aiFileEmpty';
export class FileProblemError extends Error {
  problem: FileProblem;
  constructor(problem: FileProblem) {
    super(problem);
    this.problem = problem;
  }
}

type Held = { blob: Blob; url?: string };
const held = new Map<string, Held>();

export const fileBlob = (id: string) => held.get(id)?.blob;
/** ຮູບຕົວຢ່າງ (ສະເພາະຮູບ ທີ່ຍັງຢູ່ໃນໜ່ວຍຄວາມຈຳ) */
export const filePreview = (id: string) => held.get(id)?.url;
export const dropFile = (id: string) => {
  const url = held.get(id)?.url;
  if (url) URL.revokeObjectURL(url);
  held.delete(id);
};
export const dropAllFiles = () => [...held.keys()].forEach(dropFile);

/** id ຕາມຮູບແບບທີ່ server ຮັບ: a–z 0–9 */
const newFileId = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.slice(0, 20);
const keep = (name: string, kind: AiFileKind, blob: Blob, cut?: [number, number]): AiFile => {
  const id = newFileId();
  held.set(id, { blob, ...(kind === 'image' ? { url: URL.createObjectURL(blob) } : {}) });
  return { id, name, kind, ...(cut ? { cut } : {}) };
};

/** ຮູບ → JPEG ດ້ານຍາວ ≤ 2000px (ໝູນຕາມທິດຂອງກ້ອງ, ບໍ່ມີ GPS ຂອງຮູບຕິດໄປນຳ) */
const readImage = async (file: File): Promise<AiFile> => {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new FileProblemError('aiFileImage');
  });
  const scale = Math.min(1, IMAGE_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const paper = canvas.getContext('2d');
  if (!paper) throw new FileProblemError('aiFileImage');
  // PNG ພື້ນໂປ່ງໃສ = ພື້ນຂາວ (JPEG ບໍ່ມີຄວາມໂປ່ງໃສ)
  paper.fillStyle = '#fff';
  paper.fillRect(0, 0, canvas.width, canvas.height);
  paper.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.86));
  if (!blob) throw new FileProblemError('aiFileImage');
  return keep(`${file.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`, 'image', blob);
};

/** ແຖວຂໍ້ຄວາມ → ຕັດທີ່ MAX_ROWS / MAX_CHARS */
const limitRows = (rows: string[]) => {
  let chars = 0;
  const out: string[] = [];
  for (const row of rows) {
    chars += row.length + 1;
    if (out.length >= MAX_ROWS || chars > MAX_CHARS) break;
    out.push(row);
  }
  return out;
};

const pad = (n: number) => String(n).padStart(2, '0');
const dayText = (date: Date) => {
  const day = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  const time = date.getUTCHours() || date.getUTCMinutes() ? ` ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}` : '';
  return day + time;
};

/** ຄ່າໃນຊ່ອງ Excel → ຂໍ້ຄວາມ (ສູດ = ຜົນ) */
const cellText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : dayText(value);
  // 0.1 + 0.2 ຂອງ Excel — ບໍ່ໃຫ້ມີຫາງທົດສະນິຍົມຍາວ
  if (typeof value === 'number') return String(Math.round(value * 1e6) / 1e6);
  if (typeof value !== 'object') return String(value).replace(/\s+/g, ' ').trim();
  const cell = value as { result?: unknown; richText?: { text: string }[]; text?: unknown; error?: string };
  if (cell.richText) return cellText(cell.richText.map((part) => part.text).join(''));
  if (cell.text !== undefined) return cellText(cell.text);
  if (cell.result !== undefined) return cellText(cell.result);
  return cell.error ?? '';
};

const readSheet = async (file: File): Promise<AiFile> => {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await file.arrayBuffer()).catch(() => {
    throw new FileProblemError('aiFileBroken');
  });
  const rows: string[] = [];
  let count = 0;
  const heads = new Set<string>();
  for (const sheet of book.worksheets) {
    if (sheet.state !== 'visible') continue;
    const lines: string[] = [];
    sheet.eachRow((row, number) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, column) => {
        // ຊ່ອງລວມ: ຄ່າຢູ່ຊ່ອງທຳອິດອັນດຽວ
        cells[column - 1] = cell.isMerged && cell.master.address !== cell.address ? '' : cellText(cell.value);
      });
      while (cells.length && !cells[cells.length - 1]) cells.pop();
      if (cells.some(Boolean)) lines.push(`${number}\t${Array.from(cells, (text) => text ?? '').join('\t')}`);
    });
    if (!lines.length) continue;
    const head = `## Sheet "${sheet.name}" (${lines.length} rows)`;
    heads.add(head);
    rows.push(head, ...lines);
    count += lines.length;
  }
  if (!count) throw new FileProblemError('aiFileEmpty');
  return textFile(file.name, 'sheet', rows, count, heads);
};

/** ແຖວ → ໄຟລ໌ຂໍ້ຄວາມ; ຍາວເກີນ = ບອກ AI (ໃນໄຟລ໌) ແລະ ຜູ້ໃຊ້ (cut) ວ່າອ່ານຮອດໃສ */
const textFile = (name: string, kind: 'sheet' | 'text', rows: string[], count: number, heads: Set<string> = new Set()) => {
  const shown = limitRows(rows);
  const read = shown.filter((row) => !heads.has(row)).length;
  const cut = read < count;
  if (cut) shown.push(`(Only the first ${read} of ${count} rows are here: the file is too long. Tell the user.)`);
  return keep(name, kind, new Blob([shown.join('\n')], { type: 'text/plain' }), cut ? [read, count] : undefined);
};

const readText = async (file: File): Promise<AiFile> => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Excel "Unicode Text" = UTF-16; ນອກນັ້ນ UTF-8
  const wide = bytes[0] === 0xff && bytes[1] === 0xfe;
  const text = new TextDecoder(wide ? 'utf-16le' : 'utf-8').decode(bytes);
  if (text.includes('\uFFFD') || text.includes('\0')) throw new FileProblemError('aiFileBroken');
  const lines = text.split(/\r\n|\r|\n/).map((line, index) => ({ line, number: index + 1 })).filter((row) => row.line.trim());
  if (!lines.length) throw new FileProblemError('aiFileEmpty');
  const table = /\.(csv|tsv)$/i.test(file.name);
  return textFile(file.name, table ? 'sheet' : 'text', lines.map((row) => (table ? `${row.number}\t${row.line}` : row.line)), lines.length);
};

const readPdf = async (file: File): Promise<AiFile> => {
  const head = new TextDecoder('latin1').decode(await file.slice(0, 1024).arrayBuffer());
  if (!head.includes('%PDF-')) throw new FileProblemError('aiFileBroken');
  return keep(file.name, 'pdf', new Blob([file], { type: 'application/pdf' }));
};

/** ກຽມໄຟລ໌ດຽວ — ໃຊ້ບໍ່ໄດ້ = ໂຍນ FileProblemError */
export const readFile = async (file: File): Promise<AiFile> => {
  const name = file.name.toLowerCase();
  if (!file.size) throw new FileProblemError('aiFileEmpty');
  // ຮູບຈາກກ້ອງໃຫຍ່ໄດ້ (ຫຍໍ້ກ່ອນສົ່ງ) — ນອກນັ້ນຕາມຂອບເຂດຂອງ server
  const image = file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/.test(name);
  if (file.size > (image ? 4 * MAX_FILE : MAX_FILE)) throw new FileProblemError('aiFileTooBig');
  if (image) return readImage(file);
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return readPdf(file);
  if (/\.xls[xm]$/.test(name)) return readSheet(file);
  if (name.endsWith('.xls')) throw new FileProblemError('aiFileOldExcel');
  if (/\.(csv|tsv|txt)$/.test(name) || file.type === 'text/csv' || file.type === 'text/plain') return readText(file);
  throw new FileProblemError('aiFileType');
};

/** ໄຟລ໌ທີ່ຍັງສົ່ງໄດ້ — ຈາກຂໍ້ຄວາມໃໝ່ສຸດຫາເກົ່າ ຈົນເຕັມຂອບເຂດຂອງ server */
export const sendableFiles = (newestFirst: AiFile[]) => {
  const ids = new Set<string>();
  let bytes = 0;
  for (const file of newestFirst) {
    const blob = fileBlob(file.id);
    if (!blob || ids.size >= MAX_SEND || bytes + blob.size > MAX_SEND_BYTES) continue;
    ids.add(file.id);
    bytes += blob.size;
  }
  return ids;
};
