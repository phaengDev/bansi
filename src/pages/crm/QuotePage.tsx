import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import axios from 'axios';
import { deleteApi, getApi, postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import { companyReady } from '../account/companyStore';
import type { Company } from '../hr/hrApi';
import { useMyEmployee } from '../account/accountMenus';
import { saveBlob } from '../hr/hrApi';
import { DOC_TYPES, QUOTE_DRAFT, QUOTE_STATUSES, isOpenQuote, type Quote } from './crmApi';
import { QuoteStatusPill } from './crmKit';
import QuoteFields from './QuoteFields';
import { draftOf, payloadOf, validBeforeDate, type QuoteDraft } from './quoteDraft';
import QuoteSheet, { type QuoteSheetHandle } from './QuoteSheet';
import QuoteSide from './QuoteSide';
import { quoteTemplate, templateLogo } from './quoteTemplate';

const SIDE_KEY = 'crmQuoteSide';
const readSide = () => {
  try {
    return localStorage.getItem(SIDE_KEY) !== '0';
  } catch {
    return true;
  }
};
/** ແບບຟອມເລີ່ມຕົ້ນຂອງເອກະສານໃໝ່ (ຫົວບໍລິສັດ + ໂລໂກ + ຊື່ເອກະສານຕາມປະເພດ) */
const templateFor = async (docType: number, company: Company | null) => quoteTemplate({
  docType,
  company: {
    name: company?.name_la,
    address: [company?.village, company?.district?.district_name, company?.district?.province?.province_name].filter(Boolean).join(', '),
    phones: [company?.phone1, company?.phone2].filter(Boolean).join(', '),
  },
  date: moment().format('DD/MM/YYYY'),
  logo: await templateLogo(company?.logo_url),
});
const fileNameOf = (no: string | null | undefined, title: string) =>
  `${[no, title].filter(Boolean).join(' ')}`.replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 120) || 'document';

/**
 * ໜ້າເອກະສານ CRM (ເຕັມໜ້າຕ່າງ — ບໍ່ແມ່ນ popup): ຊ້າຍ = ເນື້ອໃນແບບ Excel (ຂຽນອິດສະລະ / ນຳເຂົ້າໄຟລ໌), ຂວາ = ແຜງຂໍ້ມູນຕິດຕາມ
 * (ພັບເກັບໄດ້ — ໃຫ້ Excel ເຕັມພື້ນ). ບັນທຶກ = ສົ່ງ .xlsx ໄປເກັບໄວ້; ເປີດຫົວຂໍ້ = ໂຫຼດໄຟລ໌ນັ້ນມາສະແດງໃນລະບົບ.
 * id = null → ເອກະສານໃໝ່ (ເລີ່ມຈາກແບບຟອມ). ເປີດເບິ່ງ → ກົດ "ແກ້ໄຂ" ຈຶ່ງແກ້ເນື້ອໃນ ແລະ ຂໍ້ມູນໄດ້ (ໃບທີ່ຍັງເປີດຢູ່)
 */
const QuotePage = ({ id, onBack, onChanged, onDirty }: {
  id: number | null;
  onBack: () => void;
  onChanged: () => void;
  /** ມີສິ່ງທີ່ແກ້ແຕ່ຍັງບໍ່ບັນທຶກ (ຜູ້ເປີດໃຊ້ຖາມກ່ອນປ່ຽນໄປໃບອື່ນ) */
  onDirty?: (dirty: boolean) => void;
}) => {
  const t = useT();
  const me = useMyEmployee();
  const sheetRef = useRef<QuoteSheetHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [quoteId, setQuoteId] = useState<number | null>(id);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [editing, setEditing] = useState(!id);
  const [draft, setDraft] = useState<QuoteDraft>(() => draftOf(null));
  /** ໄຟລ໌ທີ່ສະແດງ — undefined = ກຳລັງໂຫຼດ, null = ໜ້າເປົ່າ */
  const [source, setSource] = useState<Blob | null | undefined>(undefined);
  const savedFile = useRef<Blob | null>(null);
  /** ໃບມີໄຟລ໌ ແຕ່ server ນີ້ບໍ່ພົບ (404) — ຍັງເປີດໃບໄດ້ (ຂໍ້ມູນ, ການຕິດຕາມ); ແກ້ໄຂ = ເລີ່ມເນື້ອໃນໃໝ່ຈາກແບບຟອມ / ນຳເຂົ້າ */
  const [fileMissing, setFileMissing] = useState(false);
  /** ເອກະສານໃໝ່: ຜູ້ໃຊ້ແກ້ເນື້ອໃນແລ້ວບໍ — ຍັງບໍ່ແກ້ = ປ່ຽນປະເພດແລ້ວປ່ຽນແບບຟອມຕາມ */
  const sheetTouched = useRef(false);
  /** ແບບຟອມສ້າງແບບ async (ໂຫຼດໂລໂກ) — ສະແດງແຕ່ອັນທີ່ຂໍຫຼ້າສຸດ (ປ່ຽນປະເພດໄວໆ ບໍ່ໃຫ້ອັນເກົ່າມາທັບ) */
  const templateRun = useRef(0);
  const showTemplate = async (docType: number) => {
    const run = ++templateRun.current;
    const file = await templateFor(docType, await companyReady());
    if (run === templateRun.current) setSource(file);
  };
  const [dirty, setDirty] = useState(false);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sideOpen, setSideOpenState] = useState(readSide);
  const setSideOpen = (open: boolean) => {
    setSideOpenState(open);
    try {
      localStorage.setItem(SIDE_KEY, open ? '1' : '0');
    } catch {
      // ບໍ່ມີ storage
    }
  };

  // ຜູ້ເອີ້ນສົ່ງ onBack ໃໝ່ທຸກ render — ເກັບໃນ ref ບໍ່ໃຫ້ load ຖືກສ້າງໃໝ່
  const backRef = useRef(onBack);
  useEffect(() => {
    backRef.current = onBack;
  });
  /** ໃບໃໝ່ທີ່ຫາກໍ່ບັນທຶກ: ເນື້ອໃນຢູ່ໃນມືແລ້ວ — ການໂຫຼດຄັ້ງທຳອິດຂອງ id ໃໝ່ເອົາແຕ່ຂໍ້ມູນ ບໍ່ດາວໂຫຼດໄຟລ໌ຄືນ */
  const keepSheet = useRef(false);
  const load = useCallback(async (withFile: boolean) => {
    if (!quoteId) return;
    try {
      const res = await getApi(`/crm/quote/${btoa(String(quoteId))}`);
      const row = res.data?.data as Quote;
      setQuote(row);
      if (keepSheet.current) {
        keepSheet.current = false;
        return;
      }
      if (!withFile) return;
      let file: Blob | null = null;
      let missing = false;
      if (row.file_name) {
        try {
          file = (await getApi(`/crm/quote/${btoa(String(quoteId))}/file`, { responseType: 'blob' })).data as Blob;
        } catch (error) {
          // ໄຟລ໌ຫາຍ, ຫຼື ບັນທຶກຜ່ານ server ອື່ນທີ່ໃຊ້ຖານຂໍ້ມູນດຽວກັນ (ເຊັ່ນ dev ↔ ຈິງ) — ບໍ່ດີດກັບລາຍການ
          if (!axios.isAxiosError(error) || error.response?.status !== 404) throw error;
          missing = true;
        }
      }
      setFileMissing(missing);
      savedFile.current = file;
      setSource(file);
    } catch (error) {
      Notific.error(getErrorMessage(error));
      backRef.current();
    }
  }, [quoteId]);
  useEffect(() => {
    void load(true);
  }, [load]);
  useEffect(() => {
    if (!id) void showTemplate(1);
    return () => {
      templateRun.current += 1;
    };
  }, [id]);

  const unsaved = editing && dirty;
  useEffect(() => {
    onDirty?.(unsaved);
  }, [unsaved]); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (next: Partial<QuoteDraft>) => {
    setDraft((d) => ({ ...d, ...next }));
    setDirty(true);
    if (!quoteId && next.docType && !sheetTouched.current) void showTemplate(next.docType);
  };
  const sheetEdited = () => {
    sheetTouched.current = true;
    setDirty(true);
  };
  const leave = () => {
    if (unsaved) Notific.confirm(t('crmLeaveUnsaved'), onBack);
    else onBack();
  };
  const startEdit = () => {
    if (!quote) return;
    setDraft(draftOf(quote));
    setChecked(false);
    setDirty(false);
    setEditing(true);
    if (fileMissing) void showTemplate(quote.doc_type);
  };
  const cancelEdit = () => {
    if (!quoteId) return leave();
    const discard = () => {
      setEditing(false);
      setDirty(false);
      // ໂຫຼດເນື້ອໃນທີ່ບັນທຶກໄວ້ຄືນ (blob ໃໝ່ → ອ່ານໄຟລ໌ໃໝ່) — ລຶບສິ່ງທີ່ແກ້ຖິ້ມ
      setSource(savedFile.current ? savedFile.current.slice() : null);
    };
    if (dirty) Notific.confirm(t('crmDiscardChanges'), discard);
    else discard();
  };

  const save = async () => {
    setChecked(true);
    const problem = !draft.partnerId ? 'crmPickCustomer' : !draft.title.trim() ? 'crmTitleRequired' : validBeforeDate(draft) ? 'crmValidBeforeDate' : null;
    if (problem) {
      setSideOpen(true);
      return Notific.warning(problem);
    }
    if (!sheetRef.current) return;
    try {
      setSaving(true);
      const file = await sheetRef.current.toXlsx();
      const body = new FormData();
      body.append('data', JSON.stringify(payloadOf(draft, me?._uuid ?? null)));
      body.append('file', file, 'document.xlsx');
      const res = quoteId ? await putApi(`/crm/quote/${btoa(String(quoteId))}`, body) : await postApi('/crm/quote/create', body);
      Notific.success('saveSuccessDone');
      savedFile.current = file;
      setFileMissing(false);
      setDirty(false);
      setChecked(false);
      setEditing(false);
      setSource(file);
      onChanged();
      const savedId = quoteId ?? Number(res.data?.data?._uuid);
      if (savedId === quoteId) void load(false);
      else {
        // ໃບໃໝ່: id ໃໝ່ → ໂຫຼດຂໍ້ມູນຂອງໃບ (ເລກທີ, ປະຫວັດ) ເອງ; ເນື້ອໃນຢູ່ໃນມືແລ້ວ ບໍ່ຕ້ອງດາວໂຫຼດຄືນ
        keepSheet.current = true;
        setQuoteId(savedId);
      }
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const importFile = async (file?: File) => {
    if (!file || !sheetRef.current) return;
    if (!/\.xlsx$/i.test(file.name)) return Notific.warning('crmOnlyXlsx');
    try {
      await sheetRef.current.importFile(file);
      sheetTouched.current = true;
      setDirty(true);
      if (!draft.title.trim()) patch({ title: file.name.replace(/\.xlsx$/i, '') });
    } catch (error) {
      console.error(error);
      Notific.error('crmSheetOpenFailed');
    }
  };
  const download = async () => {
    if (!sheetRef.current) return;
    try {
      // ຕອນແກ້ = ເນື້ອໃນທີ່ກຳລັງແກ້ (ລວມທີ່ຍັງບໍ່ບັນທຶກ); ເປີດເບິ່ງ = ໄຟລ໌ທີ່ບັນທຶກໄວ້
      const blob = editing || !savedFile.current ? await sheetRef.current.toXlsx() : savedFile.current;
      saveBlob(blob, `${fileNameOf(quote?.quote_no, editing ? draft.title : quote?.title ?? '')}.xlsx`);
    } catch (error) {
      console.error(error);
      Notific.error('hrDownloadFailed');
    }
  };
  const print = () => {
    if (!sheetRef.current?.print()) Notific.warning('crmNothingToPrint');
  };
  const remove = () => {
    if (!quote) return;
    Notific.confirm(`${t('crmDeleteConfirm')} ${quote.quote_no}?`, async () => {
      try {
        await deleteApi(`/crm/quote/${btoa(String(quote._uuid))}`);
        Notific.success('saveSuccessDone');
        onChanged();
        onBack();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });
  };

  const docType = editing ? draft.docType : quote?.doc_type ?? 1;
  const doc = DOC_TYPES[docType] ?? DOC_TYPES[1];
  const status = quote?.status ?? QUOTE_DRAFT;
  const subtitle = editing
    ? [t(doc.label), draft.title.trim() || t('crmUntitled')].join(' · ')
    : quote ? [quote.partner?.name, quote.title].filter(Boolean).join(' · ') : '';

  return (
    <div className={`crm-qpage${sideOpen ? '' : ' is-side-closed'}${editing ? ' is-editing' : ''}`}>
      <header className="crm-qpage-bar">
        <button type="button" className="crm-qpage-back" onClick={leave} title={t('crmBackToList')}>
          <i className="fa-solid fa-arrow-left" /> <span>{t('crmBackToList')}</span>
        </button>
        <span className={`crm-qpage-icon acc-tone ${quote ? QUOTE_STATUSES[status]?.tone ?? 'is-slate' : 'is-sky'}`}><i className={`fa-solid ${doc.icon}`} /></span>
        <div className="crm-qpage-title">
          <b>
            {quote?.quote_no ?? t('crmNewDoc')}
            {quote && <QuoteStatusPill status={status} />}
            {editing && <em className="crm-editing-tag"><i className="fa-solid fa-pen" /> {t(dirty ? 'crmEditingUnsaved' : 'crmEditing')}</em>}
          </b>
          <small>{subtitle}</small>
        </div>
        <div className="crm-qpage-actions">
          {editing ? (
            <>
              <input ref={fileInput} type="file" accept=".xlsx" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ''; }} />
              <button type="button" className="acc-rp-btn" onClick={() => fileInput.current?.click()} title={t('crmImportExcelHint')}>
                <i className="fa-solid fa-file-import" /> {t('crmImportExcel')}
              </button>
              <button type="button" className="acc-rp-btn" onClick={download}><i className="fa-solid fa-download" /> {t('crmDownloadExcel')}</button>
              <button type="button" className="acc-rp-btn" onClick={print} title={t('crmPrintHint')}><i className="fa-solid fa-print" /> {t('print')}</button>
              <button type="button" className="acc-rp-btn" onClick={cancelEdit}>{t('cancel')}</button>
              <button type="button" className="acc-class-add" disabled={saving || (!quoteId ? !canCreate : !canEdit)} onClick={save}>
                <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-check'}`} /> {t('save')}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="acc-rp-btn" disabled={!quote || fileMissing} onClick={download}><i className="fa-solid fa-download" /> {t('crmDownloadExcel')}</button>
              <button type="button" className="acc-rp-btn" disabled={!quote || source === undefined || fileMissing} onClick={print} title={t('crmPrintHint')}><i className="fa-solid fa-print" /> {t('print')}</button>
              {status === QUOTE_DRAFT && quote && (
                <button type="button" className="acc-rp-btn is-danger" disabled={!canDelete} onClick={remove}><i className="fa-solid fa-trash-can" /> {t('delete')}</button>
              )}
              {quote && isOpenQuote(status) && (
                <button type="button" className="acc-class-add" disabled={!canEdit} onClick={startEdit}><i className="fa-solid fa-pen" /> {t('edit')}</button>
              )}
            </>
          )}
          <button type="button" className={`acc-rp-btn crm-side-toggle${sideOpen ? ' is-active' : ''}`} onClick={() => setSideOpen(!sideOpen)}
            title={t(sideOpen ? 'crmHidePanel' : 'crmShowPanel')} aria-label={t(sideOpen ? 'crmHidePanel' : 'crmShowPanel')} aria-pressed={sideOpen}
          >
            <i className="fa-solid fa-table-columns" />
          </button>
        </div>
      </header>

      <div className="crm-qpage-body">
        <div className="crm-qpage-sheet">
          {fileMissing && !editing ? (
            <div className="acc-class-empty crm-sheet-empty">
              <i className="fa-solid fa-file-circle-question" />
              <p>{t('crmFileMissing')}</p>
              <small>{t('crmFileMissingHint')}</small>
            </div>
          ) : source === undefined
            ? <div className="crm-sheet-empty"><Loader size="md" content={t('loadingDots')} vertical /></div>
            : <QuoteSheet ref={sheetRef} source={source} editable={editing} onEdited={sheetEdited} />}
        </div>
        {sideOpen && (
          <aside className="crm-qpage-side">
            {editing
              ? <QuoteFields draft={draft} onChange={patch} quote={quote} checked={checked} />
              : quote
                ? <QuoteSide quote={quote} onChanged={() => { void load(false); onChanged(); }} />
                : <div className="crm-sheet-empty"><Loader size="sm" /></div>}
          </aside>
        )}
      </div>
    </div>
  );
};

export default QuotePage;
