import { useEffect, useState } from 'react';
import { Button, Modal } from 'rsuite';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { Notific } from '../../../utils/Notification';
import { getErrorMessage } from '../../../utils/useCRUD';
import { canEdit } from '../../../utils/localStorage';
import { ReasonModal } from '../setting/settingKit';
import {
  clearAccountingDeskRequest, openAccountingDesk, refreshAccountingPending, useAccountingDeskRequest, useAccountingPending,
  type DeskTab, type PendingAdvance, type PendingPayroll, type PendingRepayment,
} from '../accountingPending';
import { periodLabel } from '../../hr/attendance/attendanceApi';
import { cycleOfPeriod, cycleText, isCalendarCycle, kip } from '../../hr/payroll/payrollApi';
import { advanceApi } from '../../hr/payroll/advanceApi';
import { AdvancePayModal, ConfirmRepaymentModal } from '../../hr/payroll/advanceKit';
import PayrollPayModal from '../../hr/payroll/PayrollPayModal';
import PayrollDetail from '../../hr/payroll/PayrollDetail';
import { putApi } from '../../../utils/configApi';

const when = (value: string | null) => (value ? moment(value).format('DD/MM/YYYY HH:mm') : '');

type Action =
  | { kind: 'payrollPay' | 'payrollReturn' | 'payrollView'; row: PendingPayroll }
  | { kind: 'advancePay'; row: PendingAdvance }
  | { kind: 'repayConfirm' | 'repayReject'; row: PendingRepayment };

/**
 * ກ່ອງເຫຼືອງ "ລໍຖ້າບັນຊີ" ຢູ່ desktop (ເທິງສຸດຂອງພາບລວມ) — ວຽກເງິນທີ່ HR ສົ່ງມາ (ຫຼັກ: HR ບໍ່ແຕະເງິນ, ບັນຊີເປັນຜູ້ຈ່າຍ / ຮັບ):
 * ກ່ອງ 1 ໃບເງິນເດືອນທີ່ HR ສົ່ງມາ, ກ່ອງ 2 ເງິນເບີກທີ່ລໍຖ້າຈ່າຍ / ເງິນສົ່ງຄືນທີ່ລໍຖ້າຢືນຢັນ. ກົດ = ເປີດໜ້າຕ່າງ "ລໍຖ້າບັນຊີ"
 * (<AccountingDesk> ທີ່ AccountShell). ສະແດງສະເພາະຜູ້ເປັນບັນຊີ
 */
export const AccountingDeskCards = () => {
  const t = useT();
  const pending = useAccountingPending();
  if (!pending) return null;
  const { payrolls, advances, repayments } = pending;
  const payrollTotal = payrolls.reduce((n, p) => n + p.total_net, 0);
  const advanceCount = advances.length + repayments.length;
  const setTab = (tab: DeskTab) => openAccountingDesk(tab);
  return (
      <div className="acc-desk-cards" role="group" aria-label={t('deskTitle')}>
        <button type="button" className={`acc-desk-card${payrolls.length ? ' is-due' : ''}`} onClick={() => setTab('payroll')}>
          <span className="acc-desk-card-icon"><i className="fa-solid fa-money-check-dollar" />{payrolls.length > 0 && <em>{payrolls.length}</em>}</span>
          <span className="acc-desk-card-text">
            <b>{t('deskPayrollCard')}</b>
            <small>{payrolls.length ? `${payrolls.map((p) => periodLabel(p.period)).join(', ')} · ₭ ${kip(payrollTotal)}` : t('deskNothing')}</small>
          </span>
        </button>
        <button type="button" className={`acc-desk-card${advanceCount ? ' is-due' : ''}`} onClick={() => setTab(advances.length || !repayments.length ? 'advance' : 'repay')}>
          <span className="acc-desk-card-icon"><i className="fa-solid fa-hand-holding-dollar" />{advanceCount > 0 && <em>{advanceCount}</em>}</span>
          <span className="acc-desk-card-text">
            <b>{t('deskAdvanceCard')}</b>
            <small>{advanceCount ? t('deskAdvanceCounts').replace('{p}', String(advances.length)).replace('{r}', String(repayments.length)) : t('deskNothing')}</small>
          </span>
        </button>
      </div>
  );
};

/**
 * ໜ້າຕ່າງ "ລໍຖ້າບັນຊີ" — ແທັບ ເງິນເດືອນ (ເບິ່ງລາຍຄົນ / ຢືນຢັນຈ່າຍ / ສົ່ງຄືນ HR), ເງິນເບີກລໍຖ້າຈ່າຍ, ເງິນສົ່ງຄືນລໍຖ້າຢືນຢັນ (ຫຼື ບໍ່ຮັບ).
 * ຢູ່ AccountShell ບ່ອນດຽວ — ເປີດຈາກກ່ອງເຫຼືອງໃນ desktop ຫຼື ກົດແຈ້ງເຕືອນ (acct:*) ທີ່ແທັບນັ້ນ ບໍ່ວ່າຈະເປີດໜ້າຕ່າງໃດຢູ່
 */
const AccountingDesk = () => {
  const t = useT();
  const pending = useAccountingPending();
  const request = useAccountingDeskRequest();
  const [tab, setTab] = useState<DeskTab | null>(null);
  const [action, setAction] = useState<Action | null>(null);

  // ກ່ອງເຫຼືອງ / ແຈ້ງເຕືອນຂອງບັນຊີ → ເປີດແທັບນັ້ນ
  useEffect(() => {
    if (!request) return;
    setTab(request.tab);
    clearAccountingDeskRequest(request);
  }, [request]);

  if (!pending) return null;
  const { payrolls, advances, repayments } = pending;
  const done = () => {
    setAction(null);
    refreshAccountingPending();
  };

  const rejectRepayment = async (row: PendingRepayment, note: string) => {
    try {
      await advanceApi.rejectRepayment(row, note);
      Notific.success('advRepayRejected');
      done();
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    }
  };
  const returnPayroll = async (row: PendingPayroll, note: string) => {
    try {
      await putApi(`/payroll/return/${btoa(String(row._uuid))}`, { note });
      Notific.success('payReturned');
      done();
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    }
  };

  const tabs: { key: DeskTab; label: string; icon: string; count: number }[] = [
    { key: 'payroll', label: t('deskPayroll'), icon: 'fa-money-check-dollar', count: payrolls.length },
    { key: 'advance', label: t('deskAdvancePay'), icon: 'fa-money-bill-transfer', count: advances.length },
    { key: 'repay', label: t('deskRepay'), icon: 'fa-hand-holding-dollar', count: repayments.length },
  ];

  return (
    <>
      {tab && (
        <Modal open onClose={() => setTab(null)} size="lg" className="acc-book-modal acc-desk-modal">
          <Modal.Header>
            <div className="acc-book-modal-head">
              <span className="acc-book-modal-icon"><i className="fa-solid fa-building-columns" /></span>
              <span>
                <Modal.Title>{t('deskTitle')}</Modal.Title>
                <small>{t('deskHint')}</small>
              </span>
            </div>
          </Modal.Header>
          <Modal.Body>
            <div className="acc-type-segment acc-desk-tabs" role="tablist">
              {tabs.map((item) => (
                <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} className={tab === item.key ? 'is-active' : ''} onClick={() => setTab(item.key)}>
                  <i className={`fa-solid ${item.icon}`} /> {item.label} <em>{item.count}</em>
                </button>
              ))}
            </div>

            {tab === 'payroll' && (payrolls.length ? (
              <ul className="acc-desk-list">
                {payrolls.map((p) => (
                  <li key={p._uuid}>
                    <span className="acc-desk-item-icon is-violet"><i className="fa-solid fa-money-check-dollar" /></span>
                    <span className="acc-desk-item-text">
                      <b>{t('accountAppPayroll')} {periodLabel(p.period)}{!isCalendarCycle(cycleOfPeriod(p.period, 0, p)) && <small className="acc-desk-cycle"> · {cycleText(cycleOfPeriod(p.period, 0, p))}</small>}</b>
                      <small>
                        {p.employees} {t('hrPeople')} · {t('payGross')} {kip(p.total_gross)} · {t('payTax')} {kip(p.total_tax)} · {t('paySso')} {kip(p.total_sso_employee + p.total_sso_employer)}
                        {p.total_advance_deduction > 0 && <> · {t('payAdvanceShort')} {kip(p.total_advance_deduction)}</>}
                      </small>
                      <small className="acc-desk-by"><i className="fa-solid fa-paper-plane" /> {[p.submitted_by, when(p.submittedAt)].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="acc-desk-amount"><small>{t('payNetTotal')}</small><b>₭ {kip(p.total_net)}</b></span>
                    <span className="acc-desk-actions">
                      <button type="button" className="acc-rp-btn" onClick={() => setAction({ kind: 'payrollView', row: p })}><i className="fa-solid fa-list" /> {t('deskView')}</button>
                      <button type="button" className="acc-rp-btn is-danger" disabled={!canEdit} onClick={() => setAction({ kind: 'payrollReturn', row: p })}><i className="fa-solid fa-reply" /> {t('payReturnToHr')}</button>
                      <button type="button" className="acc-rp-btn is-primary" disabled={!canEdit} onClick={() => setAction({ kind: 'payrollPay', row: p })}><i className="fa-solid fa-money-bill-transfer" /> {t('payConfirmPay')}</button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="acc-desk-empty"><i className="fa-solid fa-circle-check" /> {t('deskNoPayroll')}</p>)}

            {tab === 'advance' && (advances.length ? (
              <ul className="acc-desk-list">
                {advances.map((a) => (
                  <li key={a._uuid}>
                    <span className="acc-desk-item-icon is-gold"><i className="fa-solid fa-hand-holding-dollar" /></span>
                    <span className="acc-desk-item-text">
                      <b>{a.employee || '—'}</b>
                      <small>{kip(a.monthly_deduction)} × {a.installments} {t('advMonths')} · {t('advStartPeriod')} {periodLabel(a.start_period)}{a.reason ? ` · ${a.reason}` : ''}</small>
                      <small className="acc-desk-by"><i className="fa-solid fa-circle-check" /> {[a.approved_by, when(a.approvedAt)].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span className="acc-desk-amount"><small>{t('advAmount')}</small><b>₭ {kip(a.amount)}</b></span>
                    <span className="acc-desk-actions">
                      <button type="button" className="acc-rp-btn is-primary" disabled={!canEdit} onClick={() => setAction({ kind: 'advancePay', row: a })}><i className="fa-solid fa-money-bill-transfer" /> {t('advPay')}</button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="acc-desk-empty"><i className="fa-solid fa-circle-check" /> {t('deskNoAdvance')}</p>)}

            {tab === 'repay' && (repayments.length ? (
              <ul className="acc-desk-list">
                {repayments.map((r) => (
                  <li key={r._uuid}>
                    <span className="acc-desk-item-icon is-emerald"><i className="fa-solid fa-money-bill-wave" /></span>
                    <span className="acc-desk-item-text">
                      <b>{r.employee || '—'}</b>
                      <small>{[r.number, moment(r.repay_date).format('DD/MM/YYYY'), r.note].filter(Boolean).join(' · ')} · {t('advBalance')} {kip(r.left)}</small>
                      <small className="acc-desk-by"><i className="fa-solid fa-user-pen" /> {r.recorded_by ?? '—'}</small>
                    </span>
                    <span className="acc-desk-amount"><small>{t('advRepayAmount')}</small><b>₭ {kip(r.amount)}</b></span>
                    <span className="acc-desk-actions">
                      <button type="button" className="acc-rp-btn is-danger" disabled={!canEdit} onClick={() => setAction({ kind: 'repayReject', row: r })}><i className="fa-solid fa-xmark" /> {t('advRepayReject')}</button>
                      <button type="button" className="acc-rp-btn is-primary" disabled={!canEdit} onClick={() => setAction({ kind: 'repayConfirm', row: r })}><i className="fa-solid fa-check" /> {t('advConfirmRepay')}</button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="acc-desk-empty"><i className="fa-solid fa-circle-check" /> {t('deskNoRepay')}</p>)}
          </Modal.Body>
          <Modal.Footer>
            <Button appearance="default" className="acc-book-btn is-cancel" onClick={() => setTab(null)}>{t('close')}</Button>
          </Modal.Footer>
        </Modal>
      )}

      {action?.kind === 'payrollPay' && (
        <PayrollPayModal payroll={action.row} onClose={() => setAction(null)} onPaid={done} />
      )}
      {action?.kind === 'payrollReturn' && (
        <ReasonModal title={`${t('payReturnToHr')} · ${periodLabel(action.row.period)}`} hint={t('payReturnHint')} icon="fa-reply"
          label={t('payReturnReason')} submitLabel={t('payReturnToHr')} onClose={() => setAction(null)} onSubmit={(note) => returnPayroll(action.row, note)}
        />
      )}
      {action?.kind === 'payrollView' && (
        <Modal open onClose={() => setAction(null)} size="full" className="acc-desk-payroll">
          <Modal.Body>
            <PayrollDetail id={action.row._uuid} mode="accounting" onBack={() => setAction(null)} onChanged={refreshAccountingPending} />
          </Modal.Body>
        </Modal>
      )}
      {action?.kind === 'advancePay' && (
        <AdvancePayModal advance={action.row} who={action.row.employee} onClose={() => setAction(null)} onSaved={done} />
      )}
      {action?.kind === 'repayConfirm' && (
        <ConfirmRepaymentModal repayment={action.row} who={action.row.employee} onClose={() => setAction(null)} onSaved={done} />
      )}
      {action?.kind === 'repayReject' && (
        <ReasonModal title={t('advRepayReject')} hint={t('advRepayRejectHint')} icon="fa-xmark"
          label={t('payReturnReason')} submitLabel={t('advRepayReject')} onClose={() => setAction(null)} onSubmit={(note) => rejectRepayment(action.row, note)}
        />
      )}
    </>
  );
};

export default AccountingDesk;
