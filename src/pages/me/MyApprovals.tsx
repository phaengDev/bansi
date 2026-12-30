import { useEffect, useState, type ReactNode } from 'react';
import { Input, Loader } from 'rsuite';
import moment from 'moment';
import { putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { useGetData } from '../hr/attendance/attendanceApi';
import { REQUEST_STATUSES, REQ_APPROVED, REQ_CANCELLED, REQ_PENDING, REQ_REJECTED, StatusTag } from '../hr/attendance/requestKit';
import { LeaveFileChips, LeaveFileGallery } from '../hr/attendance/LeaveFiles';
import { HrAvatar } from '../hr/hrKit';
import { SettingModal } from '../account/setting/settingKit';
import { APPROVAL_KINDS, refreshMyInbox, useMyInbox } from './meInbox';
import { BudgetHint } from '../account/budget/BudgetKit';
import { MY_FILES } from '../hr/budget/budgetRequestApi';
import BudgetRequestDetail from '../hr/budget/BudgetRequestDetail';
import { BudgetItemsTable, SettleSummary } from '../hr/budget/budgetRequestKit';
import { idOf, type ApprovalAction, type ApprovalItem, type ApprovalKind, type ApprovalList, type ApprovalState, type MyIntent } from './meApi';

/** ແຕ່ລະປະເພດຄຳຂໍ: ຊື່ແຖບ, ໄອຄອນ, ຄຳອະທິບາຍ ແລະ ຄຳອະທິບາຍຂອງການອະນຸມັດ */
const KIND_META: Record<ApprovalKind, { label: string; icon: string; note: string; approveHint: string }> = {
  team: { label: 'myApvTeam', icon: 'fa-people-group', note: 'myApvTeamNote', approveHint: 'myApvTeamApproveHint' },
  leave: { label: 'myApvLeave', icon: 'fa-plane-departure', note: 'myApvHrNote', approveHint: 'myApvLeaveApproveHint' },
  correction: { label: 'myApvCorrection', icon: 'fa-fingerprint', note: 'myApvHrNote', approveHint: 'corrApproveHint' },
  budget: { label: 'myApvBudget', icon: 'fa-file-invoice-dollar', note: 'myApvBudgetNote', approveHint: 'myApvBudgetApproveHint' },
  advance: { label: 'myApvAdvance', icon: 'fa-hand-holding-dollar', note: 'myApvAdvanceNote', approveHint: 'myApvAdvanceApproveHint' },
  movement: { label: 'myApvMovement', icon: 'fa-right-left', note: 'myApvMovementNote', approveHint: 'myApvMovementApproveHint' },
  overtime: { label: 'myApvOvertime', icon: 'fa-business-time', note: 'myApvOvertimeNote', approveHint: 'myApvOvertimeApproveHint' },
  swap: { label: 'myApvSwap', icon: 'fa-people-arrows', note: 'myApvSwapNote', approveHint: 'myApvSwapApproveHint' },
};

const RETURNED = { label: 'bgrReturned', tone: 'is-late', icon: 'fa-rotate-left' };
const STATE_STATUS: Record<Exclude<ApprovalState, 'returned'>, number> = { pending: REQ_PENDING, approved: REQ_APPROVED, rejected: REQ_REJECTED, cancelled: REQ_CANCELLED };
const stateMeta = (state: ApprovalState) => (state === 'returned' ? RETURNED : REQUEST_STATUSES[STATE_STATUS[state] ?? REQ_PENDING]);

const when = (date: string | null) => (date ? moment(date).format('DD/MM/YYYY HH:mm') : '—');

/** ຜູ້ຂໍ — ຮູບ, ຊື່, ລະຫັດ · ພະແນກ · ສາຂາ · ຕຳແໜ່ງ */
const Requester = ({ item, trailing }: { item: ApprovalItem; trailing?: ReactNode }) => (
  <div className="lv-review-person">
    <HrAvatar url={item.person.profile_url} name={item.person.name} />
    <span>
      <b>{item.person.name || '—'}</b>
      <small>{[item.person.emp_code, item.person.department, item.person.branch, item.person.position].filter(Boolean).join(' · ')}</small>
    </span>
    {trailing}
  </div>
);

/** ໃບສະເໜີງົບ: ລາຍການ + ລວມ, ງົບທີ່ເຫຼືອ, (ໃຊ້ເກີນ) ໄດ້ຮັບ / ໃຊ້ຈິງ ແລະ ໄຟລ໌ */
const BudgetPart = ({ budget }: { budget: NonNullable<ApprovalItem['budget']> }) => (
  <div className="bgr-apv">
    <BudgetItemsTable row={budget} />
    <SettleSummary row={budget} />
    {budget.remaining && <BudgetHint check={budget.remaining} request />}
    <LeaveFileGallery files={budget.quotes} path={MY_FILES} label="bgrQuotes" />
    <LeaveFileGallery files={budget.receipts} path={MY_FILES} label="bgrReceipts" />
  </div>
);

/** ລາຍລະອຽດ (backend ຂຽນໃຫ້ແລ້ວ) + ຄຳເຕືອນ + ເຫດຜົນ + ໃບລາທີ່ແນບ; onOpen = ເປີດໃບເຕັມ (ສະເໜີງົບ: ທາມໄລນ໌ + ພິມໃຫ້ເຊັນ) */
const Details = ({ item, onOpen }: { item: ApprovalItem; onOpen?: () => void }) => {
  const t = useT();
  return (
    <>
      <div className="my-apv-what">
        <b><i className={`fa-solid ${KIND_META[item.kind].icon}`} /> {item.title}</b>
        {onOpen && <button type="button" className="lv-act is-view" onClick={onOpen}><i className="fa-solid fa-print" /> {t('bgrViewPrint')}</button>}
        {!!item.lines.length && <ul>{item.lines.map((line, i) => <li key={i}>{line}</li>)}</ul>}
      </div>
      {!!item.warn.length && (
        <ul className="my-apv-warn">
          {item.warn.map((line, i) => <li key={i}><i className="fa-solid fa-triangle-exclamation" /> {line}</li>)}
        </ul>
      )}
      {item.reason && (
        <div className="lv-review-reason">
          <small><i className="fa-solid fa-quote-left" /> {t('leaveReason')}</small>
          <p>{item.reason}</p>
        </div>
      )}
      {item.budget && item.state === 'pending' && <BudgetPart budget={item.budget} />}
      {/* ສະເໜີງົບ: ໄຟລ໌ຢູ່ໃນ BudgetPart ແລ້ວ */}
      {!item.budget && !!item.files.length && (
        <p className="my-apv-files"><span>{t('lvFiles')}</span> <LeaveFileChips files={item.files} self /></p>
      )}
    </>
  );
};

/** ປຸ່ມຕັດສິນ — ສົ່ງກັບໃຫ້ແກ້ ມີສະເພາະປະເພດທີ່ API ສົ່ງ actions ມາ (ສະເໜີງົບ) */
const ACTIONS: Record<ApprovalAction, { label: string; title: string; hint: string; icon: string; modalIcon: string; button: string; note: string }> = {
  approve: { label: 'leaveApprove', title: 'leaveApprove', hint: '', icon: 'fa-check', modalIcon: 'fa-circle-check', button: 'is-approve', note: 'myApvNoteApproveAny' },
  return: { label: 'bgrReturn', title: 'bgrReturn', hint: 'bgrReturnHint', icon: 'fa-rotate-left', modalIcon: 'fa-rotate-left', button: 'is-return', note: 'bgrFixWhat' },
  reject: { label: 'leaveReject', title: 'leaveReject', hint: 'myApvRejectHint', icon: 'fa-xmark', modalIcon: 'fa-circle-xmark', button: 'is-reject', note: 'myApvNoteReject' },
};
const actionsOf = (item: ApprovalItem): ApprovalAction[] => [...(item.actions ?? (['approve', 'reject'] as ApprovalAction[]))].reverse();

/** ອະນຸມັດ / ປະຕິເສດ / ສົ່ງກັບໃຫ້ແກ້ + ໝາຍເຫດ (ຜູ້ຂໍເຫັນ; ສົ່ງກັບ = ຕ້ອງບອກ) → PUT /approve/me/:kind/:id/(approve|reject|return) — ຂັ້ນຕອນດຽວກັບ HR ໃນເວັບ */
const DecideModal = ({ item, action, onClose, onSaved }: { item: ApprovalItem; action: ApprovalAction; onClose: () => void; onSaved: () => void }) => {
  const t = useT();
  const approve = action === 'approve';
  const meta = ACTIONS[action];
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (action === 'return' && !note.trim()) return Notific.warning('bgrFixWhatRequired');
    try {
      setSaving(true);
      const res = await putApi(`/approve/me/${item.kind}/${idOf(item)}/${action}`, { note: note.trim() });
      Notific.success(res.data?.message ?? 'saveSuccessDone');
      onSaved();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal
      title={`${t(meta.title)} · ${t(KIND_META[item.kind].label)}`}
      hint={t(approve ? KIND_META[item.kind].approveHint : meta.hint)}
      icon={meta.modalIcon}
      saving={saving}
      onClose={onClose}
      onSubmit={submit}
      className={`lv-review-modal${action === 'reject' ? ' is-reject' : ''}`}
      submit={{ label: t(meta.label), icon: meta.icon, danger: action === 'reject' }}
    >
      <div className="lv-review">
        <Requester item={item} trailing={<small className="my-apv-when">{when(item.created_at)}</small>} />
        <Details item={item} />
        <div className="lv-review-field">
          <label>{t(action === 'return' ? 'bgrFixWhat' : 'myApvNote')}{action === 'return' && <span className="text-danger">*</span>}</label>
          <Input as="textarea" rows={3} value={note} onChange={setNote} maxLength={255} placeholder={t(approve && (item.kind === 'leave' || item.kind === 'team') ? 'myApvNoteApprove' : action === 'return' ? 'reasonPlaceholder' : meta.note)} />
        </div>
      </div>
    </SettingModal>
  );
};

/**
 * ອະນຸມັດຄຳຂໍ — ແຖບຕາມສິດ (ລາພັກລູກທີມ = ເປັນຫົວໜ້າທີມ; ລາພັກ / ລືມສະແກນ / ເບີກເງິນ / ສະເໜີງົບ = HR ຕິກສິດໃຫ້ໃນຟອມຜູ້ໃຊ້;
 * ຂໍ OT / ແລກກະ = ຫົວໜ້າທີມຂອງຄຳຂໍ ຫຼື ສິດ "ອະນຸມັດ OT / ແລກກະ" — ທີ່ຍັງລໍຂັ້ນກ່ອນ ສະແດງແຍກ ບໍ່ມີປຸ່ມ).
 * ລໍຖ້າ (ເກົ່າສຸດກ່ອນ) ພ້ອມປຸ່ມອະນຸມັດ / ປະຕິເສດ, ແລະ ທີ່ຕັດສິນແລ້ວໃນ 30 ມື້. ຄຳຂໍຂອງຕົນເອງບໍ່ສະແດງ
 */
const MyApprovals = ({ intent, onIntentDone }: { intent?: MyIntent | null; onIntentDone: () => void }) => {
  const t = useT();
  const inbox = useMyInbox();
  const kinds = APPROVAL_KINDS.filter((k) => inbox.approvals?.rights[k]);
  const [picked, setPicked] = useState<ApprovalKind | null>(null);
  // ຍັງບໍ່ເລືອກ = ແຖບທຳອິດທີ່ມີຄຳຂໍລໍຢູ່ (ບໍ່ດັ່ງນັ້ນ ແຖບທຳອິດ)
  const kind = picked && kinds.includes(picked) ? picked : kinds.find((k) => Number(inbox.approvals?.pending[k]) > 0) ?? kinds[0] ?? null;
  const { data, loading, reload } = useGetData<ApprovalList>(`/approve/me/${kind ?? 'team'}`, kind ? {} : null);
  const [deciding, setDeciding] = useState<{ item: ApprovalItem; action: ApprovalAction } | null>(null);
  /** ໃບສະເໜີງົບທີ່ເປີດເບິ່ງ (ທາມໄລນ໌ + ພິມໃຫ້ເຊັນ) */
  const [budgetId, setBudgetId] = useState<number | null>(null);

  // ຈາກແຈ້ງເຕືອນ "ມີຄຳຂໍລໍທ່ານອະນຸມັດ" — ໄປແຖບຂອງປະເພດນັ້ນ
  useEffect(() => {
    if (intent?.action !== 'tab') return;
    setPicked(intent.tab as ApprovalKind);
    onIntentDone();
  }, [intent, onIntentDone]);

  const refresh = () => {
    reload();
    refreshMyInbox();
  };

  if (!inbox.approvals) {
    return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;
  }
  if (!kind) {
    return (
      <div className="acc-rp att-page my-page">
        <div className="acc-class-empty"><i className="fa-solid fa-user-shield" /><p>{t('myApvNoRights')}</p></div>
      </div>
    );
  }

  const meta = KIND_META[kind];
  // ລໍຖ້າຂອງແຖບນີ້ (ຈາກລາຍການທີ່ໂຫຼດ — ກົງກັບສິ່ງທີ່ເຫັນ); OT / ແລກກະ ທີ່ຍັງບໍ່ຮອດຂັ້ນຂອງຂ້ອຍ = ແຍກໄວ້ລຸ່ມ, ບໍ່ມີປຸ່ມ
  const pending = (data?.pending ?? []).filter((item) => !item.locked);
  const locked = (data?.pending ?? []).filter((item) => !!item.locked);
  const recent = data?.recent ?? [];

  return (
    <div className="acc-rp att-page my-page">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <div className="acc-type-segment" role="tablist">
            {kinds.map((k) => (
              <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? 'is-active' : ''} onClick={() => setPicked(k)}>
                <i className={`fa-solid ${KIND_META[k].icon}`} /> {t(KIND_META[k].label)}
                {!!inbox.approvals!.pending[k] && <em className="is-alert">{inbox.approvals!.pending[k]}</em>}
              </button>
            ))}
          </div>
          <div className="acc-rp-actions">
            <button type="button" className="acc-rp-btn" onClick={refresh} disabled={loading} aria-label={t('reload')}><i className="fa-solid fa-rotate-right" /></button>
          </div>
        </div>
      </div>
      <p className="acc-bg-note"><i className="fa-solid fa-circle-info" /> {t(meta.note)}</p>

      {!data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : (
        <div className={`my-apv${loading ? ' is-refreshing' : ''}`}>
          <section>
            <h4 className="my-apv-head"><i className="fa-solid fa-hourglass-half" /> {t('myApvWaiting')} <em>{pending.length}</em></h4>
            {!pending.length ? (
              <div className="acc-class-empty is-compact"><i className="fa-solid fa-mug-hot" /><p>{t('myApvNothing')}</p></div>
            ) : (
              <div className="my-apv-cards">
                {pending.map((item) => (
                  <article key={item._uuid} className="my-card my-apv-card">
                    <Requester item={item} trailing={<small className="my-apv-when">{when(item.created_at)}</small>} />
                    <Details item={item} onOpen={item.budget && (() => setBudgetId(item._uuid))} />
                    <footer>
                      {actionsOf(item).map((action) => (
                        <button key={action} type="button" className={`lv-act ${ACTIONS[action].button}`} onClick={() => setDeciding({ item, action })}>
                          <i className={`fa-solid ${ACTIONS[action].icon}`} /> {t(ACTIONS[action].label)}
                        </button>
                      ))}
                    </footer>
                  </article>
                ))}
              </div>
            )}
          </section>

          {!!locked.length && (
            <section>
              <h4 className="my-apv-head"><i className="fa-solid fa-lock" /> {t('myApvLocked')} <em>{locked.length}</em></h4>
              <div className="my-apv-cards">
                {locked.map((item) => (
                  <article key={item._uuid} className="my-card my-apv-card is-locked">
                    <Requester item={item} trailing={<small className="my-apv-when">{when(item.created_at)}</small>} />
                    <Details item={item} />
                    <footer><span className="my-apv-locked"><i className="fa-solid fa-hourglass-half" /> {item.locked}</span></footer>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section>
            <h4 className="my-apv-head"><i className="fa-solid fa-clock-rotate-left" /> {t('myApvRecent')} <em>{recent.length}</em></h4>
            {!recent.length ? (
              <p className="my-empty">{t('myApvNoRecent')}</p>
            ) : (
              <div className="acc-gl-group">
                <div className="acc-rp-scroll">
                  <table className="acc-gl-table hr-table att-table">
                    <thead>
                      <tr>
                        <th>{t('myApvRequester')}</th>
                        <th>{t('myApvRequest')}</th>
                        <th>{t('status')}</th>
                        <th>{t('myApvDecidedBy')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((item) => (
                        <tr key={item._uuid}>
                          <td>
                            <span className="my-apv-who">
                              <HrAvatar url={item.person.profile_url} name={item.person.name} size="sm" />
                              <span><b>{item.person.name}</b><small className="acc-gl-ref d-block">{[item.person.department, item.person.branch].filter(Boolean).join(' · ') || item.person.emp_code}</small></span>
                            </span>
                          </td>
                          <td>
                            {item.budget
                              ? <button type="button" className="my-apv-open" title={t('viewDetail')} onClick={() => setBudgetId(item._uuid)}>{item.title} <i className="fa-solid fa-chevron-right" /></button>
                              : <b>{item.title}</b>}
                            {item.lines.map((line, i) => <small key={i} className="acc-gl-ref d-block">{line}</small>)}
                          </td>
                          <td><StatusTag meta={stateMeta(item.state)} /></td>
                          <td>
                            {item.reviewer ?? '—'}
                            <small className="acc-gl-ref d-block">{when(item.reviewed_at)}</small>
                            {item.review_note && <small className="acc-gl-ref d-block">“{item.review_note}”</small>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {budgetId !== null && <BudgetRequestDetail id={budgetId} onClose={() => setBudgetId(null)} onChanged={refresh} />}
      {deciding && <DecideModal item={deciding.item} action={deciding.action} onClose={() => setDeciding(null)} onSaved={refresh} />}
    </div>
  );
};

export default MyApprovals;
