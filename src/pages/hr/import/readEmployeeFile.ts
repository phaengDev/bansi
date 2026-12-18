import ExcelJS from 'exceljs';
import { HEAD, UPLOAD_SHEET, type HeadKey } from './employeeTemplate';

/**
 * ອ່ານໄຟລ໌ທີ່ອັບໂຫລດ (ແບບຟອມນຳເຂົ້າພະນັກງານ) → ແຖວທີ່ສົ່ງໃຫ້ server ກວດ.
 * ຊອກຖັນຕາມຊື່ຫົວຖັນ (ຍ້າຍຖັນໄດ້), ເພດ/ແຂວງ/ເມືອງ ສົ່ງລະຫັດ (ຖັນສີເທົາ) ຖ້າມີ ບໍ່ດັ່ງນັ້ນສົ່ງຊື່ — server ແປ ແລະ ກວດທຸກຢ່າງເອງ.
 * ວັນທີຂອງ Excel → YYYY-MM-DD; ແຖວຫວ່າງຂ້າມ; row = ເລກແຖວໃນ Excel (ບອກຜູ້ໃຊ້ວ່າແຖວໃດຜິດ)
 */

export type ImportRow = {
  row: number;
  first_name?: string; last_name?: string; gender?: string; birthday?: string; phone?: string; email?: string; start_date?: string;
  province?: string; district?: string; bank_account_name?: string; bank_account_no?: string; nationality?: string; ethnicity?: string; religion?: string;
};
export type ReadResult = { rows: ImportRow[] } | { error: 'noSheet' | 'noHeader' | 'empty' };

const DATE_KEYS: HeadKey[] = ['birthday', 'start_date'];
const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (date: Date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;

/** ຄ່າໃນຊ່ອງ → ຂໍ້ຄວາມ (ສູດ = ຜົນ, richText = ຂໍ້ຄວາມລວມ, hyperlink ຂອງອີເມວ = ຂໍ້ຄວາມ) */
const plain = (value: ExcelJS.CellValue): string | number | Date | null => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date || typeof value === 'number' || typeof value === 'string') return value;
  if (typeof value === 'boolean') return String(value);
  if ('result' in value) return plain(value.result as ExcelJS.CellValue);
  if ('richText' in value) return value.richText.map((part) => part.text).join('');
  if ('text' in value) return plain(value.text as ExcelJS.CellValue);
  return null;
};

/** ວັນທີ: Date ຂອງ Excel, ເລກ serial (ຊ່ອງຮູບແບບຕົວເລກ) ຫຼື ຂໍ້ຄວາມ (server ອ່ານ ວັນ/ເດືອນ/ປີ) */
const dateText = (value: string | number | Date) => {
  if (value instanceof Date) return isoOf(value);
  if (typeof value === 'number' && value > 0 && value < 80000) return isoOf(new Date(Math.round((value - 25569) * 86400000)));
  return String(value).trim();
};

const headName = (value: ExcelJS.CellValue) => String(plain(value) ?? '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();

export const readEmployeeFile = async (file: File): Promise<ReadResult> => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.getWorksheet(UPLOAD_SHEET) ?? wb.worksheets.find((sheet) => sheet.state !== 'hidden');
  if (!ws) return { error: 'noSheet' };

  // ແຖວຫົວຖັນ = ແຖວທຳອິດ (ໃນ 10 ແຖວ) ທີ່ມີ "ຊື່" ແລະ "ເບີໂທ"
  const byName = new Map<string, HeadKey>(Object.entries(HEAD).map(([key, label]) => [label, key as HeadKey]));
  let headRow = 0;
  const col = new Map<HeadKey, number>();
  for (let r = 1; r <= Math.min(10, ws.rowCount) && !headRow; r++) {
    const found = new Map<HeadKey, number>();
    ws.getRow(r).eachCell((cell, c) => {
      const key = byName.get(headName(cell.value));
      if (key && !found.has(key)) found.set(key, c);
    });
    if (found.has('first_name') && found.has('phone')) {
      headRow = r;
      found.forEach((c, key) => col.set(key, c));
    }
  }
  if (!headRow) return { error: 'noHeader' };

  const rows: ImportRow[] = [];
  for (let r = headRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const get = (key: HeadKey) => {
      const c = col.get(key);
      const value = c ? plain(row.getCell(c).value) : null;
      if (value === null || value === '') return undefined;
      if (DATE_KEYS.includes(key)) return dateText(value);
      return (value instanceof Date ? isoOf(value) : String(value)).trim() || undefined;
    };
    // ແຖວຄຳແນະນຳໃຕ້ຫົວຖັນ (ແຖວ 3 ຂອງແບບຟອມ) — ບໍ່ແມ່ນຂໍ້ມູນ
    if (r === headRow + 1 && /20 \+ 8|ຂຶ້ນເອງ|ກົດ ▾/.test([get('phone'), get('gender'), get('gender_code')].join(' '))) continue;
    // ລະຫັດທີ່ສູດຄິດໄດ້ (ຕົວເລກ) ກ່ອນ; ⚠ ຫຼື ວ່າງ = ສົ່ງຊື່ ໃຫ້ server ບອກວ່າຜິດຫຍັງ
    const code = (key: HeadKey, nameKey: HeadKey) => {
      const value = get(key);
      return value && /^\d+$/.test(value) ? value : get(nameKey);
    };
    const item: ImportRow = {
      row: r,
      first_name: get('first_name'),
      last_name: get('last_name'),
      gender: code('gender_code', 'gender'),
      birthday: get('birthday'),
      phone: get('phone'),
      email: get('email'),
      start_date: get('start_date'),
      province: code('province_code', 'province'),
      district: code('district_code', 'district'),
      bank_account_name: get('bank_account_name'),
      bank_account_no: get('bank_account_no'),
      nationality: get('nationality'),
      ethnicity: get('ethnicity'),
      religion: get('religion'),
    };
    // ແຖວທີ່ມີແຕ່ສູດ (ລະຫັດຫວ່າງ) ຫຼື ຫວ່າງໝົດ — ຂ້າມ
    if (!Object.entries(item).some(([key, value]) => key !== 'row' && value)) continue;
    rows.push(item);
  }
  return rows.length ? { rows } : { error: 'empty' };
};
