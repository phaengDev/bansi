import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Loader } from 'rsuite';
import { Workbook, type WorkbookInstance } from '@fortune-sheet/react';
import { update as formatValue, type Cell, type Image, type Sheet } from '@fortune-sheet/core';
import '@fortune-sheet/react/dist/index.css';
import { transformExcelToFortune, transformFortuneToExcel } from '@corbe30/fortune-excel';
import { useT } from '../../context/LanguageContext';
import { printSheet } from './quotePrint';

/** ສິ່ງທີ່ໜ້າເອກະສານເອີ້ນໃຊ້: ສົ່ງອອກເປັນ .xlsx (ຕອນບັນທຶກ / ດາວໂຫຼດ), ນຳເຂົ້າໄຟລ໌ Excel ແທນເນື້ອໃນ, ພິມ */
export type QuoteSheetHandle = {
  toXlsx: () => Promise<Blob>;
  importFile: (file: File) => Promise<void>;
  /** ພິມແຜ່ນທີ່ເປີດຢູ່ — false = ແຜ່ນເປົ່າ / ຍັງບໍ່ພ້ອມ */
  print: () => boolean;
};

/** ເຄື່ອງມືຂອງແຖບເທິງ — ຕັດອັນທີ່ບໍ່ໃຊ້ໃນເອກະສານ (pivot, ຕົວກັ່ນ, ຮູບໜ້າຈໍ…) ອອກ ບໍ່ໃຫ້ແຖບຍາວເກີນ */
const TOOLBAR = [
  'undo', 'redo', 'format-painter', 'clear-format', '|',
  'currency-format', 'percentage-format', 'number-decrease', 'number-increase', 'format', '|',
  'font', '|', 'font-size', '|', 'bold', 'italic', 'strike-through', 'underline', '|',
  'font-color', 'background', 'border', 'merge-cell', '|',
  'horizontal-align', 'vertical-align', 'text-wrap', '|',
  'freeze', 'image', 'comment', 'quick-formula', 'search',
];
const CELL_MENU = [
  'copy', 'paste', '|', 'insert-row', 'insert-column', 'delete-row', 'delete-column', 'delete-cell',
  'set-row-height', 'set-column-width', '|', 'clear', 'cell-format',
];
/** IFileType.XLSX ("xlsx") — enum ນີ້ບໍ່ໄດ້ export ຈາກ package */
const XLSX_TYPE = 'xlsx' as NonNullable<Parameters<typeof transformFortuneToExcel>[1]>;
/**
 * ອ່ານ .xlsx → sheets ຂອງ FortuneSheet. ບໍ່ສົ່ງ ref ຂອງ Workbook ໃຫ້ library — ມັນຕັ້ງຄວາມກວ້າງຖັນຕາມເວລາ (setTimeout) ດ້ວຍ
 * id ຂອງ sheet ທີ່ອາດບໍ່ມີແລ້ວ (ໂຫຼດຊ້ອນ / StrictMode) ແລ້ວ throw "sheet not found" — ຈຶ່ງໃສ່ຂະໜາດເອງຢູ່ລຸ່ມ
 */
const NO_REF = { current: null };
/** ພື້ນທີ່ຂຽນຂັ້ນຕ່ຳ — ໄຟລ໌ນ້ອຍ (ແບບຟອມ 28 ແຖວ) ກໍ່ຍັງມີແຖວ / ຖັນວ່າງໃຫ້ຂຽນຕໍ່ */
const MIN_ROWS = 100;
const MIN_COLUMNS = 26;
/** ຂະໜາດແຖວ / ຖັນທີ່ອ່ານບໍ່ໄດ້ (NaN, ≤ 0) ເຮັດໃຫ້ຕາຕະລາງບໍ່ແຕ້ມແຖວຕໍ່ຈາກນັ້ນ — ຕັດອອກ ໃຊ້ຄ່າເລີ່ມຕົ້ນແທນ */
const cleanSizes = (sizes: Record<string, number> | undefined) =>
  sizes && Object.fromEntries(Object.entries(sizes).filter(([, v]) => Number.isFinite(v) && v > 0));
/** ຮູບທີ່ອ່ານຈາກ .xlsx ມາເປັນ object ແລະ ຕຳແໜ່ງຢູ່ໃນ `default` — FortuneSheet ຕ້ອງການ array ທີ່ມີ id / left / top / width / height */
type ImportedImage = Partial<Image> & { originWidth?: number; originHeight?: number; default?: Partial<Pick<Image, 'left' | 'top' | 'width' | 'height'>> };
const imagesOf = (images: unknown): Image[] | undefined => {
  if (!images || typeof images !== 'object') return undefined;
  const list = (Array.isArray(images) ? images : Object.values(images)) as ImportedImage[];
  return list.filter((img) => typeof img?.src === 'string' && img.src).map((img, i) => ({
    ...img,
    id: img.id || `img_${Date.now()}_${i}`,
    src: img.src as string,
    left: Number(img.left ?? img.default?.left) || 0,
    top: Number(img.top ?? img.default?.top) || 0,
    width: Number(img.width ?? img.default?.width ?? img.originWidth) || 100,
    height: Number(img.height ?? img.default?.height ?? img.originHeight) || 100,
  }));
};
const parseXlsx = async (file: File): Promise<Sheet[]> => {
  let out: Sheet[] = [];
  await transformExcelToFortune(file, (next: Sheet[]) => {
    out = next ?? [];
  }, () => undefined, NO_REF);
  const active = out.findIndex((sheet) => Number(sheet.status) === 1);
  return out.map((sheet, i) => ({
    ...sheet,
    order: i,
    status: i === Math.max(active, 0) ? 1 : 0,
    row: Math.max(Number(sheet.row) || 0, MIN_ROWS),
    column: Math.max(Number(sheet.column) || 0, MIN_COLUMNS),
    // ໄຟລ໌ທີ່ບໍ່ກຳນົດຂະໜາດເລີ່ມຕົ້ນ ໄດ້ null → ຕາຕະລາງຄິດໄລ່ຕຳແໜ່ງບໍ່ໄດ້ (ໜ້າເປົ່າ) — ໃຊ້ຄ່າເລີ່ມຕົ້ນຂອງ FortuneSheet
    defaultRowHeight: Number(sheet.defaultRowHeight) > 0 ? Number(sheet.defaultRowHeight) : undefined,
    defaultColWidth: Number(sheet.defaultColWidth) > 0 ? Number(sheet.defaultColWidth) : undefined,
    config: sheet.config && { ...sheet.config, rowlen: cleanSizes(sheet.config.rowlen), columnlen: cleanSizes(sheet.config.columnlen) },
    celldata: sheet.celldata?.map((cell) => ({ ...cell, v: shown(cell.v) })),
    images: imagesOf(sheet.images),
  }));
};
/**
 * ປັບຊ່ອງຕອນເປີດໄຟລ໌: ຕົວເລກທີ່ມີຮູບແບບ (#,##0 …) ແຕ່ໄຟລ໌ບໍ່ມີຂໍ້ຄວາມທີ່ສະແດງ (m) → ຈັດຮູບແບບໃຫ້ (ບໍ່ດັ່ງນັ້ນສະແດງເລກດິບ)
 */
const shown = (v: Cell | null): Cell | null => {
  if (!v || typeof v !== 'object') return v;
  // ຊ່ອງຂໍ້ຄວາມວ່າງ (ມີແຕ່ຂອບ / ສີ) = ຊ່ອງວ່າງແທ້ — ບໍ່ດັ່ງນັ້ນສູດທີ່ອ້າງເຖິງ ("" × "") ເປັນ #VALUE!
  if (v.v === '' && !v.f) return { ...v, v: undefined, m: undefined, ct: v.ct && { ...v.ct, t: 'g' } };
  if (v.ct?.t !== 'n' || v.v === undefined || v.v === null || v.v === '') return v;
  const num = Number(v.v);
  if (!Number.isFinite(num)) return v;
  const fa = v.ct.fa;
  if (v.m !== undefined && v.m !== null && v.m !== '') return { ...v, v: num };
  try {
    return { ...v, v: num, m: !fa || fa === 'General' ? String(num) : String(formatValue(fa, num)) };
  } catch {
    return { ...v, v: num };
  }
};
/**
 * ຕົວເລກທີ່ປະເພດຊ່ອງບໍ່ແມ່ນ "n" (ພິມໃສ່ຊ່ອງທີ່ເຄີຍເປັນຂໍ້ຄວາມ, ຜົນຂອງສູດ IF ທີ່ເຄີຍເປັນ error) ຖືກສົ່ງອອກເປັນ General —
 * #,##0 ຫາຍ. ກ່ອນບັນທຶກ: ຊ່ອງທີ່ມີຄ່າເປັນຕົວເລກ + ມີຮູບແບບຕົວເລກ → ປະເພດ "n"
 */
const numericCells = (sheet: Sheet): Sheet => ({
  ...sheet,
  data: sheet.data?.map((row) => row.map((cell) => {
    if (!cell || typeof cell.v !== 'number' || !Number.isFinite(cell.v) || !cell.ct?.fa || cell.ct.fa === 'General' || cell.ct.t === 'n') return cell;
    return { ...cell, ct: { ...cell.ct, t: 'n' } };
  })),
});
const blankSheets = (): Sheet[] => [{ name: 'Sheet1', celldata: [], order: 0, status: 1, row: MIN_ROWS, column: MIN_COLUMNS } as Sheet];

/**
 * ເນື້ອໃນຂອງເອກະສານ CRM ແບບ Excel (FortuneSheet) — ຮູບແບບອິດສະລະ: ຕົວໜັງສື, ສີ, ຂອບ, ລວມຊ່ອງ, ສູດຄິດໄລ່.
 * source = ໄຟລ໌ .xlsx ທີ່ຈະເປີດ (ຈາກ server ຫຼື ແບບຟອມເລີ່ມຕົ້ນ); null = ໜ້າເປົ່າ.
 * editable = false → ເປີດເບິ່ງຢ່າງດຽວ (ບໍ່ມີແຖບເຄື່ອງມື). onEdited = ຜູ້ໃຊ້ແກ້ເນື້ອໃນແລ້ວ (ໄວ້ເຕືອນກ່ອນອອກ)
 */
const QuoteSheet = forwardRef<QuoteSheetHandle, { source: Blob | null; editable: boolean; onEdited?: () => void }>(({ source, editable, onEdited }, ref) => {
  const t = useT();
  const sheetRef = useRef<WorkbookInstance>(null);
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [key, setKey] = useState(0);
  const [failed, setFailed] = useState(false);
  /** ການປ່ຽນແປງຕອນໂຫຼດໄຟລ໌ (ຄວາມກວ້າງຖັນ, ຄິດໄລ່ສູດ) ບໍ່ນັບວ່າຜູ້ໃຊ້ແກ້ — ເປີດຫຼັງຂັ້ນຕອນນັ້ນແລ້ວ */
  const settled = useRef(false);
  const editedRef = useRef(onEdited);
  useEffect(() => {
    editedRef.current = onEdited;
  });

  useEffect(() => {
    let cancelled = false;
    settled.current = false;
    setFailed(false);
    const show = (next: Sheet[]) => {
      if (cancelled) return;
      setSheets(next.length ? next : blankSheets());
      setKey((k) => k + 1);
    };
    if (!source) show(blankSheets());
    else {
      parseXlsx(new File([source], 'document.xlsx')).then(show).catch((error: unknown) => {
        console.error(error);
        if (!cancelled) setFailed(true);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [source]);

  // ຫຼັງ Workbook ຂຶ້ນ (ໂຫຼດໄຟລ໌ / ປ່ຽນໂໝດເບິ່ງ-ແກ້): ໃສ່ຄວາມກວ້າງຖັນ / ສູງແຖວຂອງໄຟລ໌ ແລະ ຄິດໄລ່ສູດໃໝ່ — ສູດທີ່ໄຟລ໌ບໍ່ໄດ້ເກັບຜົນ
  // (ແບບຟອມ, ໄຟລ໌ຈາກໂປຣແກຣມອື່ນ) ສະແດງວ່າງ. ຕາຕະລາງສ້າງຊ່ອງ (data) ຊ້າກວ່າ mount ໜ້ອຍໜຶ່ງ → ລໍຈົນພ້ອມ.
  // ການປ່ຽນແປງຈາກຂັ້ນນີ້ບໍ່ນັບວ່າຜູ້ໃຊ້ແກ້ (settled ເປີດຫຼັງຈາກນີ້)
  useEffect(() => {
    if (!sheets) return;
    settled.current = false;
    let tries = 0;
    let timer = 0;
    const settle = () => {
      timer = window.setTimeout(() => {
        settled.current = true;
      }, 300);
    };
    const apply = () => {
      const api = sheetRef.current;
      const live = api?.getAllSheets() ?? [];
      if (!api || !live.some((sheet) => sheet.data)) {
        if (tries++ < 40) timer = window.setTimeout(apply, 50);
        else settle();
        return;
      }
      const byId = new Map(live.map((sheet) => [sheet.id, sheet]));
      for (const sheet of sheets) {
        const target = sheet.id ? byId.get(sheet.id) : undefined;
        if (!target || !sheet.id) continue;
        try {
          if (sheet.config?.columnlen) api.setColumnWidth(sheet.config.columnlen, { id: sheet.id });
          if (sheet.config?.rowlen) api.setRowHeight(sheet.config.rowlen, { id: sheet.id });
          if (target.data && sheet.celldata?.some((cell) => cell.v?.f)) api.calculateFormula(sheet.id);
        } catch (error) {
          console.warn(error);
        }
      }
      settle();
    };
    timer = window.setTimeout(apply, 0);
    return () => window.clearTimeout(timer);
  }, [sheets, key, editable]);

  useImperativeHandle(ref, () => ({
    toXlsx: () => {
      const api = sheetRef.current;
      if (!api) return Promise.reject(new Error('sheet not ready'));
      // ຕົວສົ່ງອອກໃຊ້ແຕ່ getAllSheets — ສົ່ງສຳເນົາທີ່ແກ້ປະເພດຕົວເລກແລ້ວ
      return transformFortuneToExcel({ current: { getAllSheets: () => api.getAllSheets().map(numericCells) } }, XLSX_TYPE, false);
    },
    print: () => !!sheetRef.current && printSheet(sheetRef.current),
    importFile: async (file: File) => {
      const next = await parseXlsx(file);
      setSheets(next.length ? next : blankSheets());
      setKey((k) => k + 1);
      editedRef.current?.();
    },
  }), []);

  if (failed) {
    return (
      <div className="acc-class-empty crm-sheet-empty">
        <i className="fa-solid fa-file-circle-exclamation" />
        <p>{t('crmSheetOpenFailed')}</p>
      </div>
    );
  }
  if (!sheets) return <div className="crm-sheet-empty"><Loader size="md" content={t('loadingDots')} vertical /></div>;
  return (
    <div className={`crm-sheet${editable ? ' is-editing' : ' is-viewing'}`}>
      <Workbook
        key={`${key}-${editable ? 'e' : 'v'}`}
        ref={sheetRef}
        data={sheets}
        lang="en"
        allowEdit={editable}
        showToolbar={editable}
        showFormulaBar={editable}
        showSheetTabs
        toolbarItems={TOOLBAR}
        cellContextMenu={editable ? CELL_MENU : ['copy']}
        headerContextMenu={editable ? undefined : []}
        sheetTabContextMenu={editable ? undefined : []}
        onChange={() => {
          if (settled.current) editedRef.current?.();
        }}
      />
    </div>
  );
});
QuoteSheet.displayName = 'QuoteSheet';

export default QuoteSheet;
