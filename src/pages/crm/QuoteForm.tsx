import { useCallback, useEffect, useRef, useState } from 'react';
import { Input, Loader } from 'rsuite';
import { deleteApi, getApi, postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import { useMyEmployee } from '../account/accountMenus';
import { useFileDrop } from '../hr/FileDrop';
import {
  MAX_QUOTE_FILE, MAX_QUOTE_UPLOAD, QUOTE_DRAFT, QUOTE_FOLLOWING, QUOTE_LOST, QUOTE_STATUSES, QUOTE_WON, firstStage, isOpenQuote, moveKind, moveQuote, quoteIdOf, stageName,
  uploadQuoteFiles, type CrmProject, type CrmStage, type Quote, type QuoteAction,
} from './crmApi';
import { refreshCrmDue } from './crmDue';
import { DropMenu } from './crmKit';
import { draftOf, payloadOf, validBeforeDate, type QuoteDraft } from './quoteDraft';
import QuoteChatter from './QuoteChatter';
import QuoteFiles from './QuoteFiles';
import QuoteFormFields from './QuoteFormFields';
import { JourneyTable, StageBar } from './QuoteStagePath';
import StageDialog from './StageDialog';

type Tab = 'files' | 'journey' | 'note';
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'files', label: 'crmTabFiles', icon: 'fa-paperclip' },
  { key: 'journey', label: 'crmJourney', icon: 'fa-route' },
  { key: 'note', label: 'crmInternalNote', icon: 'fa-lock' },
];

/** ເລື່ອນໄປໃບກ່ອນ / ຕໍ່ໄປ ໃນລາຍການທີ່ກຳລັງເບິ່ງ (index ເລີ່ມ 0) */
export type FormPager = { index: number; total: number; go: (step: 1 | -1) => void };

/**
 * ຟອມຂອງໃບ (form view ແບບ Odoo ໃນແບບຂອງເຮົາ): ແຖບຄວບຄຸມ (ກັບ, ບັນທຶກ / ຖິ້ມ, ⚙, ເລື່ອນໃບ) → ແຖບຂັ້ນ →
 * ຂໍ້ມູນ (ແກ້ໃນບ່ອນ) + ແທັບ ໄຟລ໌ທີ່ສົ່ງໃຫ້ລູກຄ້າ / ເສັ້ນທາງ / ໝາຍເຫດ, ແລະ chatter ຢູ່ຂ້າງ.
 * ໄຟລ໌ລາກວາງບ່ອນໃດກໍ່ໄດ້ໃນຟອມ: ໃບທີ່ມີແລ້ວ = ອັບທັນທີ; ໃບໃໝ່ = ລໍອັບພ້ອມຕອນບັນທຶກ.
 * ແຖບຂັ້ນ = ຂັ້ນຕອນຂອງໂປຣເຈັກທີ່ໃບຢູ່. ຍ້າຍຂັ້ນຕອນຍັງມີສິ່ງທີ່ບໍ່ບັນທຶກ = ບັນທຶກໃຫ້ກ່ອນ. ຜູ້ຕິດຕາມຈັດການໃນ chatter (ຟອມບໍ່ສົ່ງ follower_ids ທັບ)
 */
const QuoteForm = ({ id, initial, projects, crumb, pager, onBack, onChanged, onDirty }: {
  /** null = ໃບໃໝ່ */
  id: number | null;
  /** ຄ່າເລີ່ມຕົ້ນຂອງໃບໃໝ່ (ຈາກສ້າງດ່ວນໃນ kanban) */
  initial?: Partial<QuoteDraft>;
  /** ໂປຣເຈັກທັງໝົດ ລວມທີ່ປິດ (useCrmProjects) */
  projects: CrmProject[];
  /** ຊື່ໜ້າທີ່ກັບໄປ; ບໍ່ສົ່ງ = ບໍ່ມີປຸ່ມກັບ (ເປີດໃນໜ້າຕ່າງຂອງມັນເອງ) */
  crumb?: string;
  pager?: FormPager | null;
  onBack: () => void;
  onChanged: () => void;
  /** ມີສິ່ງທີ່ແກ້ແຕ່ຍັງບໍ່ບັນທຶກ (ຜູ້ເປີດໃຊ້ຖາມກ່ອນປ່ຽນໄປໃບອື່ນ) */
  onDirty?: (dirty: boolean) => void;
}) => {
  const t = useT();
  const me = useMyEmployee();
  const rootRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [quoteId, setQuoteId] = useState<number | null>(id);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [draft, setDraft] = useState<QuoteDraft>(() => ({ ...draftOf(null), ...initial }));
  // ໂປຣເຈັກ / ຂັ້ນ ທີ່ມາຈາກກະດານ ບໍ່ນັບວ່າຜູ້ໃຊ້ປ້ອນແລ້ວ
  const typed = !!(initial?.title || initial?.partnerId || initial?.total);
  const [fieldsDirty, setFieldsDirtyState] = useState(typed);
  /** ຄ່າລ່າສຸດ — ໂຫຼດຂໍ້ມູນຄືນ (ຫຼັງບັນທຶກການຕິດຕາມ) ບໍ່ທັບສິ່ງທີ່ກຳລັງພິມ */
  const fieldsDirtyRef = useRef(typed);
  const setFieldsDirty = (dirty: boolean) => {
    fieldsDirtyRef.current = dirty;
    setFieldsDirtyState(dirty);
  };
  /** ໄຟລ໌ຂອງໃບໃໝ່ທີ່ລໍອັບພ້ອມຕອນບັນທຶກ */
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState<number | null>(null);
  /** ໄຟລ໌ທີ່ເບິ່ງຢູ່ (key ໃນ QuoteFiles) — null = ອັນຫຼ້າສຸດ */
  const [viewing, setViewing] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<Tab>('files');
  /** ກ່ອງຖາມກ່ອນຍ້າຍຂັ້ນ */
  const [move, setMove] = useState<{ stage: CrmStage; action: QuoteAction } | null>(null);

  const open = !quote || isOpenQuote(quote.status);
  const readOnly = quoteId ? !quote || !open || !canEdit : !canCreate;
  const dirty = fieldsDirty || newFiles.length > 0;
  const projectOf = (projectId: number | null | undefined) => projects.find((p) => p._uuid === projectId) ?? null;
  /** ໂປຣເຈັກທີ່ໃບຢູ່ (ບັນທຶກແລ້ວ) — ໃບໃໝ່ = ທີ່ເລືອກ ຫຼື ໂປຣເຈັກທົ່ວໄປ */
  const project = quoteId ? projectOf(quote?.project_id) : projectOf(draft.projectId) ?? projects.find((p) => p.is_default) ?? null;
  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps

  // ຜູ້ເອີ້ນສົ່ງ onBack ໃໝ່ທຸກ render — ເກັບໃນ ref ບໍ່ໃຫ້ load ຖືກສ້າງໃໝ່
  const backRef = useRef(onBack);
  useEffect(() => {
    backRef.current = onBack;
  });

  const load = useCallback(async (target: number) => {
    try {
      const res = await getApi(`/crm/quote/${btoa(String(target))}`);
      const row = res.data?.data as Quote;
      setQuote(row);
      if (!fieldsDirtyRef.current) setDraft(draftOf(row));
    } catch (error) {
      Notific.error(getErrorMessage(error));
      backRef.current();
    }
  }, []);
  useEffect(() => {
    if (id) void load(id);
  }, [id, load]);

  const patch = (next: Partial<QuoteDraft>) => {
    setDraft((d) => ({ ...d, ...next }));
    setFieldsDirty(true);
  };
  const leave = (go: () => void) => {
    if (dirty) Notific.confirm(t('crmLeaveUnsaved'), go);
    else go();
  };
  const reload = () => {
    if (quoteId) void load(quoteId);
    onChanged();
  };

  const addFiles = async (files: File[]) => {
    setTab('files');
    setViewing(null);
    if (!quoteId) {
      setNewFiles([...files, ...newFiles]);
      // ຊື່ໄຟລ໌ເປັນຫົວຂໍ້ໃຫ້ກ່ອນ (ແກ້ໄດ້)
      if (!draft.title.trim()) patch({ title: files[0].name.replace(/\.[^.]+$/, '') });
      return;
    }
    try {
      setUploading(0);
      await uploadQuoteFiles(quoteId, files, setUploading);
      Notific.success('crmFilesAdded');
      reload();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setUploading(null);
    }
  };
  const drop = useFileDrop({
    saved: 0, pending: newFiles, max: MAX_QUOTE_UPLOAD, maxWarning: 'crmFilesMax', maxSize: MAX_QUOTE_FILE, sizeWarning: 'crmFileSize',
    disabled: readOnly || saving || uploading !== null, onAdd: (files) => void addFiles(files),
  });
  const openFile = (fileId: number) => {
    setTab('files');
    setViewing(String(fileId));
    tabsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  /** ບັນທຶກ — true = ສຳເລັດ */
  const save = async (): Promise<boolean> => {
    if (saving) return false;
    setChecked(true);
    const problem = !draft.partnerId ? 'crmPickCustomer' : !draft.title.trim() ? 'crmTitleRequired' : validBeforeDate(draft) ? 'crmValidBeforeDate' : null;
    if (problem) {
      rootRef.current?.querySelector('.crm-form-main')?.scrollTo({ top: 0, behavior: 'smooth' });
      Notific.warning(problem);
      return false;
    }
    try {
      setSaving(true);
      const { follower_ids, ...fields } = payloadOf(draft, me?._uuid ?? null);
      let savedId = quoteId;
      if (quoteId) {
        await putApi(`/crm/quote/${btoa(String(quoteId))}`, fields);
      } else {
        const data = { ...fields, follower_ids };
        let body: FormData | typeof data = data;
        if (newFiles.length) {
          body = new FormData();
          body.append('data', JSON.stringify(data));
          for (const file of newFiles) body.append('files', file);
        }
        savedId = Number((await postApi('/crm/quote/create', body)).data?.data?._uuid);
      }
      Notific.success('saveSuccessDone');
      setFieldsDirty(false);
      setNewFiles([]);
      setChecked(false);
      onChanged();
      setQuoteId(savedId);
      await load(savedId!);
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    if (!quoteId) return leave(onBack);
    return Notific.confirm(t('crmDiscardChanges'), () => {
      setDraft(draftOf(quote));
      setFieldsDirty(false);
      setChecked(false);
    });
  };

  const startMove = async (stage: CrmStage) => {
    if (!quote) return;
    const action = moveKind(quote.status, stage.status);
    if (!action) return;
    if (dirty) {
      const moving = draft.projectId !== quote.project_id;
      if (!(await save())) return;
      // ປ່ຽນໂປຣເຈັກນຳ = ຂັ້ນນີ້ບໍ່ແມ່ນຂອງໃບອີກແລ້ວ — ໃຫ້ເລືອກໃໝ່ຈາກແຖບຂັ້ນຂອງໂປຣເຈັກໃໝ່
      if (moving) return;
    }
    if (action !== 'direct') {
      setMove({ stage, action });
      return;
    }
    try {
      setSaving(true);
      await moveQuote(quote, stage);
      refreshCrmDue();
      Notific.success('crmMoved');
      onChanged();
      await load(quote._uuid);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!quote) return;
    Notific.confirm(`${t('crmDeleteConfirm')} ${quote.quote_no}?`, async () => {
      try {
        await deleteApi(`/crm/quote/${quoteIdOf(quote)}`);
        Notific.success('saveSuccessDone');
        onChanged();
        onBack();
      } catch (error) {
        Notific.error(getErrorMessage(error));
      }
    });
  };

  const ribbon = quote?.status === QUOTE_WON ? 'is-won' : quote?.status === QUOTE_LOST ? 'is-lost' : null;
  const loading = !!quoteId && !quote;

  return (
    <>
    <div className={`crm-form${drop.dragging && !readOnly ? ' is-dropping' : ''}`} ref={rootRef} {...drop.dropProps} onKeyDown={(e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (dirty && !readOnly) void save();
      }
    }}
    >
      <header className="crm-cp">
        <nav className="crm-crumbs" aria-label="breadcrumb">
          {crumb && <button type="button" onClick={() => leave(onBack)}><i className="fa-solid fa-arrow-left" /> {crumb}</button>}
          <b>{quote?.quote_no ?? (quoteId ? '…' : t('crmNewDoc'))}</b>
        </nav>
        {!readOnly && (
          <div className={`crm-save${dirty ? ' is-dirty' : ''}`}>
            {dirty || !quoteId ? (
              <>
                <button type="button" className="crm-btn is-primary" disabled={saving} title="Ctrl + S" onClick={() => void save()}>
                  <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`} /> {t('save')}
                </button>
                <button type="button" className="crm-btn" disabled={saving} onClick={discard}><i className="fa-solid fa-rotate-left" /> {t('crmDiscard')}</button>
                {dirty && <small>{t('crmEditingUnsaved')}</small>}
              </>
            ) : <small className="crm-muted"><i className="fa-solid fa-cloud" /> {t('crmAllSaved')}</small>}
          </div>
        )}
        <div className="crm-cp-right">
          <DropMenu icon="fa-gear" label={t('crmMoreActions')} items={[
            // ເຄີຍສົ່ງໃຫ້ລູກຄ້າແລ້ວ = ລຶບບໍ່ໄດ້ (ຍົກເລີກແທນ)
            quote?.status === QUOTE_DRAFT && !quote.sent_at && canDelete ? { key: 'delete', icon: 'fa-trash-can', label: t('delete'), danger: true, onClick: remove } : null,
          ]} />
          {pager && pager.total > 1 && (
            <div className="crm-pager">
              <span>{pager.index + 1} / {pager.total}</span>
              <button type="button" disabled={pager.index <= 0} title={t('crmPrevQuote')} aria-label={t('crmPrevQuote')} onClick={() => leave(() => pager.go(-1))}><i className="fa-solid fa-chevron-left" /></button>
              <button type="button" disabled={pager.index >= pager.total - 1} title={t('crmNextQuote')} aria-label={t('crmNextQuote')} onClick={() => leave(() => pager.go(1))}><i className="fa-solid fa-chevron-right" /></button>
            </div>
          )}
        </div>
      </header>

      <StageBar quote={quote} project={loading ? null : project} stageId={draft.stageId} disabled={!canEdit || saving || loading} onMove={(stage) => void startMove(stage)} />

      <div className="crm-form-body">
        <div className="crm-form-main">
          {/* ກຳລັງບັນທຶກ = ພິມບໍ່ໄດ້ຊົ່ວຄາວ (ຄ່າທີ່ພິມລະຫວ່າງນັ້ນຈະຖືກຂໍ້ມູນໃໝ່ທັບ) */}
          <article className="crm-paper" aria-busy={loading || saving || undefined} inert={saving}>
            {ribbon && quote && <span className={`crm-ribbon ${ribbon}`}><span>{stageName(quote.stage, quote.status, t)}</span></span>}
            {quote?.status_reason && !open && (
              <p className={`crm-closed-reason ${ribbon}`}><i className={`fa-solid ${QUOTE_STATUSES[quote.status].icon}`} /> {quote.status_reason}</p>
            )}
            {loading
              ? <div className="crm-blank"><Loader size="md" content={t('loadingDots')} vertical /></div>
              : <QuoteFormFields draft={draft} onChange={patch} quote={quote} projects={projects} checked={checked} readOnly={readOnly} onDocTypesSaved={onChanged} />}

            <div className="crm-tabs" role="tablist" ref={tabsRef}>
              {TABS.filter((x) => x.key !== 'journey' || quote).map((x) => (
                <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} className={tab === x.key ? 'is-active' : ''} onClick={() => setTab(x.key)}>
                  <i className={`fa-solid ${x.icon}`} /> {t(x.label)}
                  {x.key === 'files' && !!(quote?.files?.length || newFiles.length) && <em>{(quote?.files?.length ?? 0) + newFiles.length}</em>}
                  {x.key === 'note' && draft.note.trim() && <span className="crm-tab-dot" />}
                </button>
              ))}
            </div>

            <div className="crm-tab-pane" role="tabpanel">
              {tab === 'files' && !loading && (
                <QuoteFiles quote={quote} nextStage={firstStage(project, QUOTE_FOLLOWING)} pending={newFiles} dragging={drop.dragging} uploading={uploading} readOnly={readOnly} selected={viewing}
                  onSelect={setViewing} onPick={drop.add} onRemovePending={(file) => setNewFiles(newFiles.filter((f) => f !== file))}
                  onChanged={reload} onSent={() => { const next = firstStage(project, QUOTE_FOLLOWING); if (next) void startMove(next); }}
                />
              )}
              {tab === 'journey' && quote && <JourneyTable quote={quote} />}
              {tab === 'note' && (readOnly
                ? <p className="crm-note-read">{draft.note.trim() || t('crmNoInternalNote')}</p>
                : <Input as="textarea" rows={8} value={draft.note} onChange={(v) => patch({ note: v })} maxLength={5000} placeholder={t('crmInternalNoteHint')} aria-label={t('crmInternalNote')} />)}
            </div>
          </article>
        </div>

        <aside className="crm-form-side">
          {quote
            ? <QuoteChatter quote={quote} onChanged={reload} onOpenFile={(file) => openFile(file._uuid)} />
            : loading
              ? <div className="crm-blank"><Loader size="sm" /></div>
              : <p className="crm-chatter-wait"><i className="fa-regular fa-comments" /> {t('crmChatterAfterSave')}</p>}
        </aside>
      </div>

    </div>
    {/* ນອກ .crm-form: event ຂອງກ່ອງ (ວາງໄຟລ໌, Ctrl+S) ບໍ່ຂຶ້ນມາຮອດຟອມ */}
    {move && quote && <StageDialog quote={quote} stage={move.stage} action={move.action} onClose={() => setMove(null)} onSaved={reload} />}
    </>
  );
};

export default QuoteForm;
