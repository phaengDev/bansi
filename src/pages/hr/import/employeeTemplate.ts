import ExcelJS from 'exceljs';

/**
 * ແບບຟອມນຳເຂົ້າພະນັກງານ (.xlsx) — ໄຟລ໌ດຽວກັນທຸກບໍລິສັດ: ມີແຕ່ຂໍ້ມູນພື້ນຖານ ແລະ ລາຍການທີ່ຄືກັນທຸກບໍລິສັດ (ເພດ, ແຂວງ, ເມືອງ).
 * ພະແນກ, ຕຳແໜ່ງ, ສາຂາ, ກະ, ທະນາຄານ… ເປັນຂອງແຕ່ລະບໍລິສັດ — ຕັ້ງໃນລະບົບຫຼັງນຳເຂົ້າ (ແກ້ໄຂຫຼາຍຄົນ).
 * ເລືອກຈາກ "ຊື່" (dropdown) ແລ້ວລະຫັດຂຶ້ນເອງໃນຖັນສີເທົາ; ລາຍການເມືອງມີສະເພາະເມືອງຂອງແຂວງທີ່ເລືອກ.
 * ໂຫຼດແບບ lazy (import()) — exceljs ໃຫຍ່, ບໍ່ໃຫ້ຢູ່ໃນ chunk ຂອງໜ້າພະນັກງານ
 */

export type TemplateProvince = {
  _uuid: number;
  province_name: string;
  province_name_en?: string | null;
  districts?: { _uuid: number; district_name: string; district_name_en?: string | null }[];
};

/** ຫົວຖັນ (ແຖວ 2) — ໃຊ້ຮ່ວມກັບຕົວອ່ານໄຟລ໌ (readEmployeeFile) */
export const HEAD = {
  first_name: 'ຊື່', last_name: 'ນາມສະກຸນ', gender: 'ເພດ', gender_code: 'ລະຫັດເພດ', birthday: 'ວັນເດືອນປີເກີດ', phone: 'ເບີໂທ', email: 'ອີເມວ',
  start_date: 'ວັນເຂົ້າວຽກ', province: 'ແຂວງ', province_code: 'ລະຫັດແຂວງ', district: 'ເມືອງ', district_code: 'ລະຫັດເມືອງ',
  bank_account_name: 'ຊື່ບັນຊີ', bank_account_no: 'ເລກບັນຊີ', nationality: 'ສັນຊາດ', ethnicity: 'ຊົນເຜົ່າ', religion: 'ສາສະໜາ',
} as const;
export type HeadKey = keyof typeof HEAD;

export const UPLOAD_SHEET = 'ພະນັກງານ';
export const TEMPLATE_FILE = 'ແບບຟອມນຳເຂົ້າພະນັກງານ';
const ROWS = 5000;
const FIRST = 4;
const LAST = FIRST + ROWS - 1;
const FONT = 'Phetsarath OT';
const AUTO = 'F2F4F7';
const GENDERS: [number, string][] = [[1, 'ຊາຍ'], [2, 'ຍິງ']];

type Kind = 'text' | 'date' | 'pick' | 'code';
type Col = { key: HeadKey; req?: boolean; w?: number; hint?: string; kind: Kind; list?: 'Gender' | 'Province' | 'District' };
const GROUPS: { title: string; color: string; cols: Col[] }[] = [
  { title: 'ຂໍ້ມູນພື້ນຖານ', color: 'DCEBFA', cols: [
    { key: 'first_name', req: true, w: 18, kind: 'text' },
    { key: 'last_name', w: 18, kind: 'text' },
    { key: 'gender', req: true, w: 10, hint: 'ກົດ ▾ ເລືອກ', kind: 'pick', list: 'Gender' },
    { key: 'gender_code', kind: 'code', list: 'Gender', w: 9 },
    { key: 'birthday', w: 14, hint: 'ວັນ/ເດືອນ/ປີ', kind: 'date' },
    { key: 'phone', req: true, w: 15, hint: '20 + 8 ຕົວເລກ ເຊັ່ນ 2055551234 — ໃຊ້ເຂົ້າ app, ຫ້າມຊ້ຳ', kind: 'text' },
    { key: 'email', w: 22, kind: 'text' },
  ] },
  { title: 'ເຂົ້າວຽກ', color: 'DDF3E6', cols: [
    { key: 'start_date', w: 14, hint: 'ວັນ/ເດືອນ/ປີ — ບໍ່ບັງຄັບ', kind: 'date' },
  ] },
  { title: 'ທີ່ຢູ່', color: 'FFF1D6', cols: [
    { key: 'province', w: 20, hint: 'ກົດ ▾ ເລືອກ', kind: 'pick', list: 'Province' },
    { key: 'province_code', kind: 'code', list: 'Province', w: 10 },
    { key: 'district', w: 24, hint: 'ເລືອກແຂວງກ່ອນ — ລາຍການມີສະເພາະເມືອງຂອງແຂວງນັ້ນ', kind: 'pick', list: 'District' },
    { key: 'district_code', kind: 'code', list: 'District', w: 10 },
  ] },
  { title: 'ບັນຊີຮັບເງິນເດືອນ', color: 'E3F7EE', cols: [
    { key: 'bank_account_name', w: 22, kind: 'text' },
    { key: 'bank_account_no', w: 20, hint: 'ທະນາຄານ ຕັ້ງໃນລະບົບຫຼັງອັບໂຫລດ', kind: 'text' },
  ] },
  { title: 'ຂໍ້ມູນສ່ວນຕົວ', color: 'FDECEE', cols: [
    { key: 'nationality', w: 12, kind: 'text' },
    { key: 'ethnicity', w: 12, kind: 'text' },
    { key: 'religion', w: 12, kind: 'text' },
  ] },
];

const STEPS = [
  'ປ້ອນໃນຊີດ "ພະນັກງານ" ເລີ່ມແຖວທີ 4 — 1 ແຖວ = 1 ຄົນ. ສູງສຸດ 5,000 ຄົນຕໍ່ໄຟລ໌',
  'ຖັນທີ່ມີ * ສີແດງ ຕ້ອງປ້ອນ: ຊື່, ເພດ, ເບີໂທ. ປ້ອນຊື່ແລ້ວ ຖ້າຖັນບັງຄັບຍັງຫວ່າງ ຈະເປັນສີແດງ',
  'ເບີໂທ = ເບີເຂົ້າ app ຂອງພະນັກງານ: 20 ແລ້ວຕາມດ້ວຍ 8 ຕົວເລກ (ເຊັ່ນ 2055551234), ຫ້າມຊ້ຳກັນ. ເບີຊ້ຳໃນໄຟລ໌ ຈະເປັນສີແດງ',
  'ຖັນສີຟ້າ (ເພດ, ແຂວງ, ເມືອງ): ກົດລູກສອນ ▾ ໃນຊ່ອງ ແລ້ວເລືອກຊື່. ລະຫັດຂຶ້ນເອງໃນຖັນສີເທົາຂ້າງໆ',
  'ເມືອງ: ເລືອກແຂວງກ່ອນ — ລາຍການເມືອງຈະມີສະເພາະເມືອງຂອງແຂວງນັ້ນ. ປ່ຽນແຂວງແລ້ວ ໃຫ້ເລືອກເມືອງໃໝ່',
  'ຖັນສີເທົາ = ລະຫັດທີ່ລະບົບໃຊ້ ຂຶ້ນເອງ, ບໍ່ຕ້ອງປ້ອນ. ຂຶ້ນ "⚠ …" = ຊ່ອງເບື້ອງຊ້າຍຍັງບໍ່ຖືກ ໃຫ້ເລືອກໃໝ່ຈາກລາຍການ',
  'ວັນເດືອນປີເກີດ ແລະ ວັນເຂົ້າວຽກ ປ້ອນແບບ ວັນ/ເດືອນ/ປີ ເຊັ່ນ 12/05/1995',
  'ລະຫັດພະນັກງານ ລະບົບອອກໃຫ້ເອງ',
  'ພະແນກ, ຕຳແໜ່ງ, ສາຂາ, ກະເຂົ້າວຽກ, ທະນາຄານ, ເງິນເດືອນ … ຕັ້ງໃນລະບົບຫຼັງອັບໂຫລດ — ເລືອກຫຼາຍຄົນແລ້ວຕັ້ງພ້ອມກັນໄດ້',
  'ຢ່າປ່ຽນຊື່ຫົວຖັນ ແລະ ຢ່າລຶບຖັນ — ຖັນທີ່ບໍ່ໃຊ້ ປະຫວ່າງໄວ້. ແຖວສີເຫຼືອງ 2 ແຖວ = ຕົວຢ່າງ, ລຶບອອກ ຫຼື ຂຽນທັບ',
  'ອັບໂຫລດແລ້ວ ລະບົບສະແດງໜ້າກວດ (ແຖວໃດຜິດ ຍ້ອນຫຍັງ) ກ່ອນບັນທຶກແທ້',
];

const thin = { style: 'thin' as const, color: { argb: 'FFD5DEE6' } };
const border = { top: thin, left: thin, bottom: thin, right: thin };
const fill = (hex: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${hex}` } });
const font = (o: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: FONT, size: 10, ...o });
const codeStyle = { font: { bold: true, color: { argb: 'FF1D7FC4' } }, align: { horizontal: 'center' as const }, fill: 'E6F2FB' };

const titleRow = (sheet: ExcelJS.Worksheet, text: string, sub?: string) => {
  sheet.getCell('A1').value = text;
  sheet.getCell('A1').font = font({ size: 14, bold: true, color: { argb: 'FF14314D' } });
  if (sub) {
    sheet.getCell('A2').value = sub;
    sheet.getCell('A2').font = font({ italic: true, color: { argb: 'FF7B8A97' } });
  }
};
const headCell = (cell: ExcelJS.Cell, text: string, bg = '14314D') => {
  cell.value = text;
  cell.font = font({ bold: true, color: { argb: 'FFFFFFFF' } });
  cell.fill = fill(bg);
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  cell.border = border;
};
const bodyCell = (cell: ExcelJS.Cell, value: ExcelJS.CellValue, opts: { font?: Partial<ExcelJS.Font>; align?: Partial<ExcelJS.Alignment>; fill?: string | null } = {}) => {
  cell.value = value;
  cell.font = font(opts.font);
  cell.border = border;
  cell.alignment = { vertical: 'middle', ...(opts.align ?? {}) };
  if (opts.fill) cell.fill = fill(opts.fill);
};
const warnStyle: Partial<ExcelJS.Style> = { font: { color: { argb: 'FFC4343A' }, bold: true }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFFECEB' } } };
const missingStyle: Partial<ExcelJS.Style> = { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFFD9D9' } } };

/** ສ້າງໄຟລ໌ — provinces ຈາກ GET /address/province (ພ້ອມເມືອງ) */
export const buildEmployeeTemplate = async (provinces: TemplateProvince[]): Promise<ArrayBuffer> => {
  const sorted = [...provinces].sort((a, b) => a._uuid - b._uuid);
  const provinceName = new Map(sorted.map((p) => [p._uuid, p.province_name]));
  // ເມືອງຕ້ອງຢູ່ຕິດກັນຕາມແຂວງ — dropdown ເມືອງຕັດເອົາສະເພາະແຂວງທີ່ເລືອກ (OFFSET)
  const districts = sorted.flatMap((p) => [...(p.districts ?? [])].sort((a, b) => a._uuid - b._uuid).map((d) => ({ ...d, province: p._uuid })));

  const wb = new ExcelJS.Workbook();
  wb.creator = 'bansi';
  wb.calcProperties = { fullCalcOnLoad: true };
  const ws = wb.addWorksheet(UPLOAD_SHEET, { properties: { tabColor: { argb: 'FF0E7A52' } }, views: [{ state: 'frozen', xSplit: 2, ySplit: 3 }] });
  const wa = wb.addWorksheet('ແຂວງ-ເມືອງ', { properties: { tabColor: { argb: 'FFE8891A' } }, views: [{ state: 'frozen', ySplit: 3 }] });
  const wc = wb.addWorksheet('ລະຫັດອື່ນ', { properties: { tabColor: { argb: 'FF1D7FC4' } } });
  const wi = wb.addWorksheet('ວິທີປ້ອນ', { properties: { tabColor: { argb: 'FF7B8A97' } } });

  // ---- ແຂວງ-ເມືອງ (ອ້າງອີງ) ----
  titleRow(wa, 'ລະຫັດແຂວງ ແລະ ເມືອງ', 'ຂໍ້ມູນອ້າງອີງ — ບໍ່ຕ້ອງແກ້. ໃນຊີດ ພະນັກງານ ເລືອກຊື່ແຂວງ/ເມືອງ ຈາກລາຍການ ແລ້ວລະຫັດຂຶ້ນເອງ');
  ['ລະຫັດແຂວງ', 'ຊື່ແຂວງ', 'English'].forEach((h, i) => headCell(wa.getCell(3, 1 + i), h, i === 0 ? '1D7FC4' : '14314D'));
  sorted.forEach((p, i) => {
    bodyCell(wa.getCell(4 + i, 1), p._uuid, codeStyle);
    bodyCell(wa.getCell(4 + i, 2), p.province_name);
    bodyCell(wa.getCell(4 + i, 3), p.province_name_en ?? '', { font: { color: { argb: 'FF7B8A97' } } });
  });
  ['ລະຫັດເມືອງ', 'ຊື່ເມືອງ', 'ລະຫັດແຂວງ', 'ຊື່ແຂວງ', 'English'].forEach((h, i) => headCell(wa.getCell(3, 5 + i), h, i === 0 ? '1D7FC4' : '14314D'));
  districts.forEach((d, i) => {
    const shade = sorted.findIndex((p) => p._uuid === d.province) % 2 ? 'F7F9FB' : null;
    bodyCell(wa.getCell(4 + i, 5), d._uuid, codeStyle);
    bodyCell(wa.getCell(4 + i, 6), d.district_name, { fill: shade });
    bodyCell(wa.getCell(4 + i, 7), d.province, { align: { horizontal: 'center' }, fill: shade });
    bodyCell(wa.getCell(4 + i, 8), provinceName.get(d.province) ?? '', { fill: shade });
    bodyCell(wa.getCell(4 + i, 9), d.district_name_en ?? '', { font: { color: { argb: 'FF7B8A97' } }, fill: shade });
  });
  [10, 22, 20, 2, 11, 24, 10, 20, 24].forEach((w, i) => (wa.getColumn(i + 1).width = w));
  wa.getRow(3).height = 22;
  const pEnd = 3 + Math.max(1, sorted.length);
  const dEnd = 3 + Math.max(1, districts.length);
  wb.definedNames.add(`'ແຂວງ-ເມືອງ'!$A$4:$A$${pEnd}`, 'ProvinceCodes');
  wb.definedNames.add(`'ແຂວງ-ເມືອງ'!$B$4:$B$${pEnd}`, 'ProvinceNames');
  wb.definedNames.add(`'ແຂວງ-ເມືອງ'!$E$4:$E$${dEnd}`, 'DistrictCodes');
  wb.definedNames.add(`'ແຂວງ-ເມືອງ'!$F$4:$F$${dEnd}`, 'DistrictNames');
  wb.definedNames.add(`'ແຂວງ-ເມືອງ'!$G$4:$G$${dEnd}`, 'DistrictProv');

  // ---- ລະຫັດອື່ນ: ເພດ ----
  titleRow(wc, 'ລະຫັດອື່ນ', 'ຂໍ້ມູນອ້າງອີງ — ບໍ່ຕ້ອງແກ້');
  wc.mergeCells(3, 1, 3, 2);
  headCell(wc.getCell(3, 1), 'ເພດ');
  GENDERS.forEach(([code, name], r) => {
    bodyCell(wc.getCell(4 + r, 1), code, codeStyle);
    bodyCell(wc.getCell(4 + r, 2), name);
  });
  wc.getColumn(1).width = 9;
  wc.getColumn(2).width = 16;
  wc.getRow(3).height = 22;
  wb.definedNames.add(`'ລະຫັດອື່ນ'!$A$4:$A$${3 + GENDERS.length}`, 'GenderCodes');
  wb.definedNames.add(`'ລະຫັດອື່ນ'!$B$4:$B$${3 + GENDERS.length}`, 'GenderNames');

  // ---- ພະນັກງານ (ຊີດອັບໂຫລດ) ----
  const cols = GROUPS.flatMap((g) => g.cols);
  const idx = new Map(cols.map((c, i) => [c.key, i + 1]));
  const letter = (key: HeadKey) => ws.getColumn(idx.get(key)!).letter;
  let start = 1;
  for (const g of GROUPS) {
    const end = start + g.cols.length - 1;
    if (end > start) ws.mergeCells(1, start, 1, end);
    const cell = ws.getCell(1, start);
    cell.value = g.title;
    cell.font = font({ bold: true, size: 11, color: { argb: 'FF14314D' } });
    cell.fill = fill(g.color);
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = border;
    start = end + 1;
  }
  cols.forEach((c, i) => {
    const auto = c.kind === 'code';
    const head = ws.getCell(2, i + 1);
    head.value = c.req
      ? { richText: [{ text: HEAD[c.key], font: font({ bold: true, color: { argb: 'FF14314D' } }) }, { text: ' *', font: font({ bold: true, color: { argb: 'FFC4343A' } }) }] }
      : HEAD[c.key];
    head.font = font({ bold: true, color: { argb: auto ? 'FF7B8A97' : 'FF14314D' } });
    head.fill = fill(auto ? AUTO : c.kind === 'pick' ? 'E6F2FB' : 'FFFFFF');
    head.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    head.border = { ...border, bottom: { style: 'medium', color: { argb: 'FF14314D' } } };
    const hint = ws.getCell(3, i + 1);
    hint.value = auto ? 'ຂຶ້ນເອງ' : c.hint ?? '';
    hint.font = font({ size: 8.5, italic: true, color: { argb: auto ? 'FF9AA7B3' : c.kind === 'pick' ? 'FF1D7FC4' : 'FF7B8A97' } });
    hint.fill = fill(auto ? AUTO : 'FAFBFC');
    hint.alignment = { vertical: 'top', horizontal: 'center', wrapText: true };
    hint.border = border;
    const column = ws.getColumn(i + 1);
    column.width = c.w ?? 14;
    if (c.kind === 'text') column.numFmt = '@';
    if (c.kind === 'date') column.numFmt = 'dd/mm/yyyy';
  });
  ws.getRow(1).height = 20;
  ws.getRow(2).height = 30;
  ws.getRow(3).height = 44;

  // ຖັນລະຫັດ (ສີເທົາ) = ສູດຈາກຖັນເລືອກທາງຊ້າຍ; ເມືອງຊອກດ້ວຍ ແຂວງ + ຊື່ (ຊື່ເມືອງຊ້ຳກັນໄດ້ຕ່າງແຂວງ ເຊັ່ນ ໄຊເສດຖາ)
  const provinceCode = letter('province_code');
  const codeFormula = (c: Col, r: number) => {
    const x = `${ws.getColumn(idx.get(c.key)! - 1).letter}${r}`;
    if (c.list !== 'District') return `IF(${x}="","",IFERROR(INDEX(${c.list}Codes,MATCH(${x},${c.list}Names,0)),"⚠ ເລືອກຈາກລາຍການ"))`;
    const p = `${provinceCode}${r}`;
    const hit = `SUMIFS(DistrictCodes,DistrictProv,${p},DistrictNames,${x})`;
    return `IF(${x}="","",IF(ISNUMBER(${p}),IF(${hit}>0,${hit},"⚠ ເມືອງນີ້ບໍ່ຢູ່ໃນແຂວງທີ່ເລືອກ"),"⚠ ເລືອກແຂວງກ່ອນ"))`;
  };
  for (const c of cols.filter((x) => x.kind === 'code')) {
    for (let r = FIRST; r <= LAST; r++) {
      const cell = ws.getCell(r, idx.get(c.key)!);
      cell.value = { formula: codeFormula(c, r) } as ExcelJS.CellFormulaValue;
      cell.font = font({ bold: true, color: { argb: 'FF1D7FC4' } });
      cell.fill = fill(AUTO);
      cell.alignment = { horizontal: 'center' };
    }
    ws.addConditionalFormatting({
      ref: `${letter(c.key)}${FIRST}:${letter(c.key)}${LAST}`,
      rules: [{ type: 'containsText', operator: 'containsText', text: '⚠', priority: 1, style: warnStyle }],
    });
  }
  // exceljs ມີ dataValidations.add (ກວດທັງຊ່ວງເທື່ອດຽວ) ແຕ່ type ບໍ່ໄດ້ປະກາດໄວ້
  const validations = (ws as unknown as { dataValidations: { add: (range: string, rule: ExcelJS.DataValidation) => void } }).dataValidations;
  const WHAT = { Gender: 'ເພດ', Province: 'ແຂວງ', District: 'ເມືອງ' } as const;
  for (const c of cols.filter((x) => x.kind === 'pick')) {
    const district = c.list === 'District';
    validations.add(`${letter(c.key)}${FIRST}:${letter(c.key)}${LAST}`, {
      type: 'list',
      allowBlank: true,
      formulae: [district ? `OFFSET(DistrictNames,MATCH($${provinceCode}${FIRST},DistrictProv,0)-1,0,COUNTIF(DistrictProv,$${provinceCode}${FIRST}),1)` : `${c.list}Names`],
      showErrorMessage: true,
      errorStyle: 'stop',
      errorTitle: `${WHAT[c.list!]}ບໍ່ຖືກ`,
      error: district ? 'ເລືອກແຂວງກ່ອນ ແລ້ວກົດ ▾ ເລືອກເມືອງຈາກລາຍການ' : `ກົດ ▾ ເລືອກ${WHAT[c.list!]}ຈາກລາຍການ`,
      ...(district ? { showInputMessage: true, promptTitle: 'ເມືອງ', prompt: 'ເລືອກແຂວງກ່ອນ — ລາຍການມີສະເພາະເມືອງຂອງແຂວງນັ້ນ' } : {}),
    });
  }
  // ເບີໂທ: 20 + 8 ຕົວເລກ (020… ກໍ່ຮັບ — ລະບົບຕັດ 0 ອອກ); ເບີຊ້ຳໃນໄຟລ໌ = ສີແດງ
  const phone = letter('phone');
  const ph = `${phone}${FIRST}`;
  validations.add(`${phone}${FIRST}:${phone}${LAST}`, {
    type: 'custom',
    allowBlank: true,
    formulae: [`OR(AND(LEN(${ph})=10,LEFT(${ph},2)="20",ISNUMBER(--${ph})),AND(LEN(${ph})=11,LEFT(${ph},3)="020",ISNUMBER(--${ph})))`],
    showErrorMessage: true,
    errorStyle: 'stop',
    errorTitle: 'ເບີໂທບໍ່ຖືກ',
    error: 'ເບີໂທຕ້ອງເປັນ 20 ແລ້ວຕາມດ້ວຍ 8 ຕົວເລກ ເຊັ່ນ 2055551234',
    showInputMessage: true,
    promptTitle: 'ເບີໂທ (ເຂົ້າ app)',
    prompt: '20 + 8 ຕົວເລກ ເຊັ່ນ 2055551234 — ຫ້າມຊ້ຳກັບຄົນອື່ນ',
  });
  ws.addConditionalFormatting({
    ref: `${phone}${FIRST}:${phone}${LAST}`,
    rules: [{ type: 'expression', priority: 3, formulae: [`AND(${ph}<>"",COUNTIF($${phone}$${FIRST}:$${phone}$${LAST},${ph})>1)`], style: { ...warnStyle, fill: missingStyle.fill } }],
  });
  const name = letter('first_name');
  for (const c of cols.filter((x) => x.req)) {
    const L = letter(c.key);
    ws.addConditionalFormatting({
      ref: `${L}${FIRST}:${L}${LAST}`,
      rules: [{ type: 'expression', priority: 2, formulae: [`AND(OR($${name}${FIRST}<>"",$${phone}${FIRST}<>""),${L}${FIRST}="")`], style: missingStyle }],
    });
  }

  // ແຖວຕົວຢ່າງ 2 ແຖວ (ສີເຫຼືອງ) — ລະບົບບໍ່ນຳເຂົ້າ ຖ້າລືມລຶບ; ລະຫັດຄິດໄວ້ກ່ອນ ໃຫ້ເຫັນແມ່ນແຕ່ໃນ preview ທີ່ບໍ່ຄິດສູດ
  const sample = (provinceId: number, districtId: number) => {
    const p = sorted.find((x) => x._uuid === provinceId);
    const d = p?.districts?.find((x) => x._uuid === districtId);
    return p && d ? { province: p.province_name, province_code: p._uuid, district: d.district_name, district_code: d._uuid } : {};
  };
  const examples: Partial<Record<HeadKey, ExcelJS.CellValue>>[] = [
    { first_name: 'ສົມພອນ', last_name: 'ວົງສະຫວັນ', gender: 'ຊາຍ', gender_code: 1, birthday: new Date(Date.UTC(1995, 4, 12)), phone: '2055551234',
      email: 'somphone@example.com', start_date: new Date(Date.UTC(2026, 0, 2)), ...sample(1001, 10004), bank_account_name: 'SOMPHONE VONGSAVANH',
      bank_account_no: '0101200012345678', nationality: 'ລາວ', ethnicity: 'ລາວ', religion: 'ພຸດ' },
    { first_name: 'ມະນີວອນ', last_name: 'ພົມມະຈັນ', gender: 'ຍິງ', gender_code: 2, phone: '2099998888', ...sample(1013, 10102), nationality: 'ລາວ' },
  ];
  examples.forEach((ex, i) => {
    const r = FIRST + i;
    cols.forEach((c) => {
      const cell = ws.getCell(r, idx.get(c.key)!);
      if (c.kind === 'code') {
        cell.value = { formula: codeFormula(c, r), result: (ex[c.key] ?? '') as string | number } as ExcelJS.CellFormulaValue;
        return;
      }
      if (ex[c.key] !== undefined) cell.value = ex[c.key]!;
      cell.fill = fill('FFF8D6');
      cell.font = font();
    });
  });
  ws.getCell(FIRST, 1).note = 'ແຖວສີເຫຼືອງ 2 ແຖວ = ຕົວຢ່າງ. ລຶບອອກ ຫຼື ຂຽນທັບ ກ່ອນອັບໂຫລດ';

  // ---- ວິທີປ້ອນ ----
  titleRow(wi, 'ວິທີປ້ອນຂໍ້ມູນພະນັກງານ');
  ['ຂໍ້', 'ລາຍລະອຽດ'].forEach((h, i) => headCell(wi.getCell(3, 1 + i), h));
  STEPS.forEach((step, i) => {
    bodyCell(wi.getCell(4 + i, 1), i + 1, { align: { horizontal: 'center' }, font: { bold: true } });
    bodyCell(wi.getCell(4 + i, 2), step, { align: { wrapText: true } });
    wi.getRow(4 + i).height = 30;
  });
  wi.getColumn(1).width = 6;
  wi.getColumn(2).width = 110;

  wb.views = [{ x: 0, y: 0, width: 20000, height: 12000, activeTab: 0, firstSheet: 0, visibility: 'visible' }];
  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>;
};
