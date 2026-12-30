import { useCallback, useEffect, useState } from 'react';
import { Button, Loader, Modal } from 'rsuite';
import { deleteApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { BudgetHint } from '../../account/budget/BudgetKit';
import { refreshAccountingPending } from '../../account/accountingPending';
import ExpenseForm from '../../account/journal/ExpenseForm';
import type { TreasuryAccount } from '../../account/ledger/TreasuryAccountForm';
import { ReasonModal } from '../../account/setting/settingKit';
import { LeaveFileGallery } from '../attendance/LeaveFiles';
import { refreshHrPending } from '../hrPending';
import { BudgetConfirmModal, BudgetPayModal } from './BudgetPayModals';
import BudgetRequestPrint from './BudgetRequestPrint';
import BudgetSettleForm from './BudgetSettleForm';
import { MY_FILES, PAY_TO_SHOP, STAFF_FILES, budgetMoney, day, idOf, kindOf, loadBudgetRequest, staffStep, type BudgetRequestDetailRow, type StaffStep } from './budgetRequestApi';
import { BudgetItemsTable, BudgetPersonLine, BudgetStatePill, BudgetSteps, BudgetTimeline, KindIcon, SettleSummary } from './budgetRequestKit';

type Dialog = 'approve' | 'reject' | 'return' | 'cancel' | 'settle/return' | 'pay' | 'shop' | 'confirm' | 'settle';

/** ກ່ອງຂໍເຫດຜົນຂອງແຕ່ລະການຕັດສິນ */
const REASONS: Partial<Record<Dialog, { title: string; hint: string; icon: string; label: string }>> = {
  reject: { title: 'bgrReject', hint: 'bgrRejectHint', icon: 'fa-xmark', label: 'bgrRejectReason' },
  return: { title: 'bgrReturn', hint: 'bgrReturnHint', icon: 'fa-rotate-left', label: 'bgrFixWhat' },
  'settle/return': { title: 'bgrSettleReturn', hint: 'bgrSettleReturnHint', icon: 'fa-rotate-left', label: 'bgrFixWhat' },
  cancel: { title: 'bgrCancel', hint: 'bgrCancelHint', icon: 'fa-ban', label: 'bgrCancelReason' },
};

/**
 * ລາຍລະອຽດໃບສະເໜີງົບ ອັນດຽວ ໃຊ້ທຸກບ່ອນ — ຂັ້ນຕອນ, ລາຍການ, ໄຟລ໌, ງົບທີ່ເຫຼືອ (ຜູ້ອະນຸມັດ / ບັນຊີ), ທາມໄລນ໌, ໃບພິມໃຫ້ເຊັນ ແລະ ປຸ່ມຕາມທີ່ API ອະນຸຍາດ (can).
 * mine = ຂອງຕົນເອງ (ແກ້ / ຖອນຄືນ / ຍົກເລີກ / ສະຫຼຸບ); ບໍ່ດັ່ງນັ້ນ = HR, ຜູ້ອະນຸມັດ, ບັນຊີ
 */
const BudgetRequestDetail = ({ id, mine = false, start, onEdit, onClose, onChanged }: {
  id: number;
  mine?: boolean;
  /** ເປີດກ່ອງນີ້ເລີຍ ຫຼັງໂຫຼດແລ້ວ (ປຸ່ມລັດໃນລາຍການ) */
  start?: Dialog;
  /** ແກ້ຮ່າງ / ໃບທີ່ຖືກສົ່ງກັບ — ຂອງຕົນເອງ ຫຼື HR ແກ້ແທນ (ບໍ່ສົ່ງ = ບໍ່ມີປຸ່ມ) */
  onEdit?: (row: BudgetRequestDetailRow) => void;
  onClose: () => void;
  onChanged: () => void;
}) => {
  const t = useT();
  const [row, setRow] = useState<BudgetRequestDetailRow | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [accounts, setAccounts] = useState<TreasuryAccount[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await loadBudgetRequest(id, mine);
      setRow(data);
      return data;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      onClose();
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, mine]);

  useEffect(() => {
    load().then((data) => {
      const allowed: Partial<Record<Dialog, boolean | undefined>> = data ? { pay: data.can.pay, confirm: data.can.confirm, settle: data.can.settle } : {};
      if (start && allowed[start]) setDialog(start);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const changed = () => {
    load();
    onChanged();
    if (mine) return;
    refreshHrPending();
    refreshAccountingPending();
  };

  /** ຂັ້ນຕອນຂອງ HR / ບັນຊີ / ຜູ້ອະນຸມັດ — true = ສຳເລັດ */
  const step = async (name: StaffStep, note?: string) => {
    if (!row) return false;
    try {
      setBusy(true);
      const res = await staffStep(name, row, note ? { note } : {});
      Notific.success(res.message);
      changed();
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const own = async (action: 'recall' | 'cancel' | 'remove') => {
    if (!row) return;
    try {
      setBusy(true);
      const res = action === 'remove' ? await deleteApi(`/budget-request/me/${idOf(row)}`) : await putApi(`/budget-request/me/${idOf(row)}/${action}`, {});
      Notific.success(res.data?.message ?? 'saveSuccessDone');
      if (action === 'recall') {
        // ຖອນຄືນ = ຢາກແກ້ — ເປີດຟອມໃຫ້ເລີຍ
        const fresh = await load();
        onChanged();
        if (fresh && onEdit) onEdit(fresh);
        return;
      }
      onChanged();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  /** ຈ່າຍໃຫ້ຮ້ານ: ຟອມບັນທຶກລາຍຈ່າຍ ຕ້ອງມີລາຍຊື່ບັນຊີເງິນຄັງ */
  const openShop = async () => {
    try {
      setBusy(true);
      const res = await postApi('/treasury-account/fetch', {});
      setAccounts(res.data?.data ?? []);
      setDialog('shop');
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const can = row?.can ?? {};
  const files = mine ? MY_FILES : STAFF_FILES;
  const reason = dialog ? REASONS[dialog] : undefined;
  const settled = row && row.actual !== null && row.pay_mode !== PAY_TO_SHOP;
  const button = (key: string, icon: string, label: string, onClick: () => void, tone: 'is-save' | 'is-cancel' | 'is-delete' = 'is-cancel', disabled = false) => (
    <Button key={key} appearance={tone === 'is-save' ? 'primary' : 'default'} className={`acc-book-btn ${tone}`} disabled={busy || disabled} onClick={onClick}>
      <i className={`fa-solid ${icon}`} /> {t(label)}
    </Button>
  );

  return (
    <Modal open onClose={onClose} size="md" className="acc-book-modal acs-modal is-wide bgr-detail">
      <Modal.Header>
        <div className="acc-book-modal-head">
          {row ? <KindIcon kind={row.kind} /> : <span className="acc-book-modal-icon"><i className="fa-solid fa-file-invoice-dollar" /></span>}
          <span>
            <Modal.Title>{row?.title ?? '…'}</Modal.Title>
            {row && <small>{[row.number, t(kindOf(row.kind).label), `${t('bgrNeededBy')} ${day(row.needed_date)}`].filter(Boolean).join(' · ')}</small>}
          </span>
        </div>
      </Modal.Header>
      <Modal.Body>
        {!row ? <div className="text-center py-5"><Loader content={t('loadingDots')} vertical /></div> : (
          <div className="acc-book-main bgr-body">
            <div className="bgr-top">
              <span className="bgr-amount">
                <small>{t('bgrTotal')}</small>
                <b>{budgetMoney(row.amount, row)}</b>
              </span>
              <span className="bgr-top-side">
                <BudgetStatePill state={row.state} />
                {row.overdue && <em className="bgr-overdue"><i className="fa-solid fa-clock" /> {t('bgrOverdue')} {day(row.settle_due)}</em>}
                {row.state === 'paid' && !row.overdue && row.settle_due && <small>{t('bgrSettleBy')} {day(row.settle_due)}</small>}
              </span>
            </div>
            <BudgetSteps row={row} />

            <div className="bgr-cols">
              <div className="bgr-main">
                {!mine && row.employee && <BudgetPersonLine person={row.employee} />}
                {row.review_note && ['returned', 'rejected', 'cancelled', 'paid'].includes(row.state) && (
                  <p className={`acc-bg-note is-warn bgr-review${row.state === 'rejected' ? ' is-bad' : ''}`}>
                    <i className="fa-solid fa-quote-left" /> <span>{row.review_note}{row.reviewer && <small> — {row.reviewer}</small>}</span>
                  </p>
                )}
                {row.budget && <BudgetHint check={row.budget} request />}

                {row.reason && <div className="lv-review-reason"><small><i className="fa-solid fa-align-left" /> {t('bgrReason')}</small><p>{row.reason}</p></div>}
                {!!row.items.length && <BudgetItemsTable row={row} />}
                {settled && <SettleSummary row={row} />}
                {settled && row.settle_note && <div className="lv-review-reason"><small><i className="fa-solid fa-receipt" /> {t('bgrSettleNote')}</small><p>{row.settle_note}</p></div>}

                <dl className="adv-facts bgr-facts">
                  {row.sub && <div><dt>{t('bgrExpenseItem')}</dt><dd>{row.sub.name}<small> · {row.sub.category}</small></dd></div>}
                  {row.pay_date && <div><dt>{t(row.pay_mode === PAY_TO_SHOP ? 'bgrStepPayShop' : 'bgrStepPay')}</dt><dd>{day(row.pay_date)}{!mine && row.account && <small> · {row.account}</small>}</dd></div>}
                  {row.confirm_date && row.pay_mode !== PAY_TO_SHOP && <div><dt>{t('bgrConfirmDate')}</dt><dd>{day(row.confirm_date)}</dd></div>}
                </dl>

                <LeaveFileGallery files={row.quotes} path={files} label="bgrQuotes" />
                <LeaveFileGallery files={row.receipts} path={files} label="bgrReceipts" />
              </div>
              {!!row.logs.length && (
                <aside className="bgr-side">
                  <h6 className="adv-heading"><i className="fa-solid fa-clock-rotate-left" /> {t('bgrHistory')}</h6>
                  <BudgetTimeline row={row} />
                </aside>
              )}
            </div>
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        {/* ຂອງຕົນເອງ */}
        {mine && can.remove && button('remove', 'fa-trash', 'delete', () => Notific.confirm(t('bgrRemoveConfirm'), () => own('remove')), 'is-delete')}
        {mine && can.cancel && button('cancelMine', 'fa-ban', 'bgrCancel', () => Notific.confirm(t('bgrCancelConfirm'), () => own('cancel')), 'is-delete')}
        {/* HR ຍົກເລີກແທນ */}
        {!mine && can.cancel && button('cancel', 'fa-ban', 'bgrCancel', () => setDialog('cancel'), 'is-delete', !canEdit)}
        <Button appearance="default" className="acc-book-btn is-cancel" onClick={onClose}>{t('close')}</Button>
        {row && button('print', 'fa-print', 'bgrPrint', () => setPrinting(true))}
        {mine && can.recall && button('recall', 'fa-rotate-left', 'bgrRecall', () => own('recall'))}
        {mine && can.edit && row && button('edit', 'fa-pen', row.state === 'returned' ? 'bgrFixAndSend' : 'edit', () => onEdit?.(row), 'is-save')}
        {!mine && can.edit && row && onEdit && button('editFor', 'fa-pen', 'bgrFixFor', () => onEdit(row), 'is-save', !canEdit)}
        {can.settle && button('settle', 'fa-receipt', mine ? 'bgrSettle' : 'bgrSettleFor', () => setDialog('settle'), mine ? 'is-save' : 'is-cancel', !mine && !canEdit)}
        {/* ບັນຊີ */}
        {can.unpay && button('unpay', 'fa-rotate-left', 'bgrUnpay', () => Notific.confirm(t('bgrUnpayConfirm'), () => step('unpay')), 'is-cancel', !canEdit)}
        {can.undo && button('undo', 'fa-rotate-left', 'bgrUndo', () => Notific.confirm(t('bgrUndoConfirm'), () => step('settle/undo')), 'is-cancel', !canEdit)}
        {can.settle_return && button('settleReturn', 'fa-rotate-left', 'bgrReturn', () => setDialog('settle/return'), 'is-cancel', !canEdit)}
        {/* ຜູ້ອະນຸມັດ */}
        {can.reject && button('reject', 'fa-xmark', 'bgrReject', () => setDialog('reject'))}
        {can.return && button('return', 'fa-rotate-left', 'bgrReturn', () => setDialog('return'))}
        {can.approve && button('approve', 'fa-check', row?.state === 'over' ? 'bgrApproveOver' : 'leaveApprove', () => Notific.confirm(
          t(row?.budget?.has_budget && row.budget.after < 0 ? 'bgrApproveOverBudget' : 'bgrApproveConfirm').replace('{amount}', row ? budgetMoney(row.state === 'over' ? -(row.left ?? 0) : row.amount, row) : ''),
          () => step('approve'),
        ), 'is-save')}
        {can.pay && button('pay', 'fa-money-bill-transfer', 'bgrPay', () => setDialog('pay'), 'is-save', !canEdit)}
        {can.confirm && button('confirm', 'fa-check', 'bgrConfirm', () => setDialog('confirm'), 'is-save', !canEdit)}
      </Modal.Footer>

      {row && reason && (
        <ReasonModal title={t(reason.title)} hint={t(reason.hint)} icon={reason.icon} label={t(reason.label)} submitLabel={t(reason.title)} closeLabel={t('close')}
          danger={dialog === 'reject' || dialog === 'cancel'} onClose={() => setDialog(null)} onSubmit={(note) => step(dialog as StaffStep, note)}
        />
      )}
      {row && printing && <BudgetRequestPrint row={row} onClose={() => setPrinting(false)} />}
      {row && dialog === 'pay' && <BudgetPayModal row={row} onShop={openShop} onClose={() => setDialog(null)} onSaved={changed} />}
      {row && dialog === 'confirm' && <BudgetConfirmModal row={row} onClose={() => setDialog(null)} onSaved={changed} />}
      {row && dialog === 'settle' && <BudgetSettleForm row={row} staff={!mine} onClose={() => setDialog(null)} onSaved={changed} />}
      {row && dialog === 'shop' && accounts && (
        <ExpenseForm data={null} accounts={accounts} onClose={() => setDialog(null)} onSaved={changed}
          budget={{
            _uuid: row._uuid, number: row.number ?? '', title: row.title, amount: row.amount, currency_id: row.currency.currency_id,
            sub: row.sub, items: row.items.map((item) => ({ name: item.name, qty: item.quantity, unit: item.unit ?? '', price: item.unit_price })),
          }}
        />
      )}
    </Modal>
  );
};

export default BudgetRequestDetail;
