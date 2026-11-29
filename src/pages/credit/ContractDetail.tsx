import { useCallback, useEffect, useState } from 'react';
import moment from 'moment';
import { Loader, Modal } from 'rsuite';
import { deleteApi, getApi, postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { canCreate, canDelete, canEdit } from '../../utils/localStorage';
import { useT } from '../../context/LanguageContext';
import { PaymentsTable, ScheduleTable } from '../account/loans/loanKit';
import { LOAN_METHODS, money, showDate } from '../account/loans/loanApi';
import { PAYMENT_TYPES, REPAY_AUTO_DEBIT, customerAddress, type ContractDetail as Detail, type ContractPayment, type Waiver } from './creditApi';
import ContractPrint from './ContractPrint';
import StatementPrint from './StatementPrint';
import DisbursementPrint from './DisbursementPrint';
import DocumentsPanel from './DocumentsPanel';
import { ClosureBanner, RecoverForm, RestructureForm, WriteOffForm } from './riskForms';
import CollectForm from './CollectForm';
import ReceiptPrint from './ReceiptPrint';
import { FollowUpForm, FollowUpList, PenaltyPanel, WaiveForm } from './collectKit';
import { CollateralList, DetailTabs, GuarantorList, InfoRows, RiskChip, creditTermText } from './creditKit';
import PaymentTimeline from './PaymentTimeline';
import { RepaymentForm, repaymentText } from './RepaymentForm';

const myUserId = () => Number(localStorage.getItem('userid')) || 0;

type Tab = 'timeline' | 'schedule' | 'payments' | 'penalty' | 'followups' | 'security' | 'documents' | 'manage';

/**
 * ສັນຍາສິນເຊື່ອ — ຍອດຄ້າງ / ງວດຕໍ່ໄປ / ກາຍກຳນົດ / ດອກເບ້ຍ ແລະ ຄ່າທຳນຽມທີ່ໄດ້ຮັບ, ຕາຕະລາງຜ່ອນ, ການຊຳລະ (ຍົກເລີກໄດ້),
 * ຫຼັກຊັບ + ຜູ້ຄ້ຳ, ຂໍ້ມູນລູກຄ້າ; ຮັບຊຳລະ (ຟອມດຽວກັບເງິນກູ້), ຍົກເລີກການປ່ອຍກູ້ (ກ່ອນມີການຊຳລະ / ດອກເບ້ຍຄ້າງ)
 */
/**
 * openReceipt = ເປີດໃບຮັບເງິນຂອງການຊຳລະນີ້ທັນທີ (ຫຼັງຮັບຊຳລະຈາກໜ້າຕິດຕາມໜີ້);
 * openVoucher = ເປີດໃບຮັບເງິນກູ້ທັນທີ (ຫຼັງປ່ອຍກູ້ — ໃຫ້ລູກຄ້າເຊັນຮັບເງິນ)
 */
const ContractDetail = ({ id, onClose, onChanged, openReceipt, openVoucher }: {
  id: number;
  onClose: () => void;
  onChanged: () => void;
  openReceipt?: number;
  openVoucher?: boolean;
}) => {
  const t = useT();
  const [loan, setLoan] = useState<Detail | null>(null);
  const [tab, setTab] = useState<Tab>(openReceipt ? 'payments' : 'timeline');
  const [form, setForm] = useState<'collect' | 'waive' | 'followup' | 'restructure' | 'writeoff' | 'recover' | 'print' | 'statement' | 'voucher' | 'repayment' | null>(openVoucher ? 'voucher' : null);
  /** ເປີດສັນຍາອື່ນ (ສັນຍາໃໝ່ / ເດີມ ຂອງການປັບໂຄງສ້າງ) */
  const [otherId, setOtherId] = useState<number | null>(null);
  /** ໃບຮັບເງິນທີ່ກຳລັງເບິ່ງ / ພິມ (ເລກການຊຳລະ) */
  const [receiptId, setReceiptId] = useState<number | null>(openReceipt ?? null);

  const load = useCallback(async () => {
    try {
      const res = await getApi(`/credit/contract/${id}`);
      setLoan(res.data?.data ?? null);
    } catch (err) {
      Notific.error(getErrorMessage(err));
      onClose();
    }
  }, [id, onClose]);

  useEffect(() => {
    load();
  }, [load]);

  const changed = () => {
    load();
    onChanged();
  };

  if (!loan) {
    return (
      <Modal open onClose={onClose} size="lg" className="acc-ln-detail">
        <Modal.Body><div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div></Modal.Body>
      </Modal>
    );
  }

  const cur = loan.currency;
  const paidPct = loan.principal > 0 ? Math.min(100, Math.round((loan.paid_principal / loan.principal) * 100)) : 0;
  const method = LOAN_METHODS.find((m) => m.value === Number(loan.method));
  const active = loan.payments.filter((p) => Number(p.status) === 1);
  const penalties = active.reduce((n, p) => n + (Number(p.penalty) || 0), 0);
  const c = loan.customer;

  const undo = () => Notific.confirm(`${t('crUndoDisburseConfirm')} ${loan.loan_code}`, async () => {
    try {
      await postApi(`/credit/contract/${loan._uuid}/undo-disburse`, {});
      Notific.success('acsSaved');
      onChanged();
      onClose();
    } catch (err) {
      Notific.error(getErrorMessage(err));
    }
  });

  const undoWaiver = (w: Waiver) => Notific.confirm(`${t('crUndoWaiverConfirm')} ${money(w.amount, cur)}`, async () => {
    try {
      await deleteApi(`/credit/penalty/${w._uuid}`);
      Notific.success('acsSaved');
      changed();
    } catch (err) {
      Notific.error(getErrorMessage(err));
    }
  });

  const undoWriteOff = () => Notific.confirm(`${t('crUndoWriteOffConfirm')} ${loan.loan_code}`, async () => {
    try {
      await deleteApi(`/credit/writeoff/${loan.closure.writeoff!._uuid}`);
      Notific.success('acsSaved');
      changed();
    } catch (err) {
      Notific.error(getErrorMessage(err));
    }
  });
  const undoRestructure = () => Notific.confirm(`${t('crUndoRestructureConfirm')} ${loan.closure.restructured_into?.other_code ?? ''}`, async () => {
    try {
      await deleteApi(`/credit/restructure/${loan.closure.restructured_into!._uuid}`);
      Notific.success('acsSaved');
      changed();
    } catch (err) {
      Notific.error(getErrorMessage(err));
    }
  });

  const open = !loan.closed;
  const writtenOff = Number(loan.close_reason) === 4;
  // ຈ່າຍຄົບ / ປິດກ່ອນກຳນົດແລ້ວ ແຕ່ຫຼັກຊັບຍັງຖືຢູ່ → ຕ້ອງສົ່ງຄືນລູກຄ້າ
  const paidOff = loan.closed && [1, 2].includes(Number(loan.close_reason));
  const toReturn = paidOff ? loan.collaterals.filter((x) => Number(x.status) === 1) : [];
  const returnCollaterals = (list: typeof toReturn) => Notific.confirm(
    `${t('crReturnConfirmN').replace('{n}', String(list.length))} ${list.map((x) => x.description).join(', ')}`,
    async () => {
      try {
        for (const x of list) await putApi(`/credit/collateral/${x._uuid}`, { status: 2 });
        Notific.success('acsSaved');
        changed();
      } catch (err) {
        Notific.error(getErrorMessage(err));
      }
    },
  );
  /** ການຈັດການທີ່ມີຜົນຕໍ່ບັນຊີ — ແຕ່ລະອັນມີຄຳອະທິບາຍ */
  const actions = [
    { key: 'print', icon: 'fa-print', label: t('crAgreement'), hint: t('crAgreementHint'), show: true, run: () => setForm('print') },
    { key: 'voucher', icon: 'fa-money-bill-transfer', label: t('crPayoutVoucher'), hint: t('crPayoutVoucherHint'), show: true, run: () => setForm('voucher') },
    { key: 'statement', icon: 'fa-file-invoice', label: t('crStatementTitle'), hint: t('crStatementHint'), show: true, run: () => setForm('statement') },
    { key: 'restructure', icon: 'fa-shuffle', label: t('crRestructure'), hint: loan.penalty.due > 0 ? t('crRestructureNeedsPenalty') : t('crRestructureHint'), show: open && canEdit, run: () => setForm('restructure') },
    { key: 'writeoff', icon: 'fa-skull-crossbones', label: t('crWriteOff'), hint: t('crWriteOffHint'), show: open && canDelete, run: () => setForm('writeoff'), danger: true },
    { key: 'recover', icon: 'fa-hand-holding-dollar', label: t('crRecover'), hint: t('crRecoverHint'), show: writtenOff && canCreate, run: () => setForm('recover') },
    { key: 'undo', icon: 'fa-rotate-left', label: t('crUndoDisburse'), hint: t('crUndoDisburseHint'), show: open && canDelete && !loan.locked && !!loan.application, run: undo, danger: true },
  ].filter((a) => a.show);

  // ຄຳຂໍຍົກເວັ້ນຄ່າປັບ: ຄົນທີສອງອະນຸມັດ / ປະຕິເສດ
  const decideWaiver = (approve: boolean) => Notific.confirm(
    `${t(approve ? 'crWaiveApproveConfirm' : 'crWaiveRejectConfirm')} ${loan.waive_pending ? money(loan.waive_pending.amount, cur) : ''}`,
    async () => {
      try {
        await postApi(`/credit/contract/${loan._uuid}/waive/decide`, { approve });
        Notific.success('acsSaved');
        changed();
      } catch (err) {
        Notific.error(getErrorMessage(err));
      }
    },
  );

  const cancelPayment = (paymentId: number, number: string | null) => Notific.confirm(`${t('lnCancelPaymentConfirm')} ${number ?? ''}`, async () => {
    try {
      await putApi(`/loan/payment/cancel/${paymentId}`, {});
      Notific.success('acsSaved');
      changed();
    } catch (err) {
      Notific.error(getErrorMessage(err));
    }
  });

  return (
    <Modal open onClose={onClose} size="lg" className="acc-ln-detail cr-detail">
      <Modal.Header>
        <div className="acc-ln-head">
          <span className="acc-ln-head-icon is-lent"><i className="fa-solid fa-file-signature" /></span>
          <span className="acc-ln-head-text">
            <Modal.Title>{c?.full_name ?? loan.counterparty}</Modal.Title>
            <small>
              <span className="acc-fs-code">{loan.loan_code}</span>
              {[loan.contract_no, loan.product?.name_la, `${loan.annual_rate}% ${t('lnPerYear')}`, method && t(method.label),
                creditTermText(loan.term, loan.frequency_days, loan.frequency_months, t), cur?.name].filter(Boolean).join(' · ')}
            </small>
          </span>
          <span className="acc-ln-head-actions">
            <button type="button" className="acc-rp-btn" onClick={() => setForm('print')} title={t('crAgreement')}><i className="fa-solid fa-print" /> {t('crAgreementShort')}</button>
            <button type="button" className="acc-rp-btn" onClick={() => setForm('statement')} title={t('crStatementTitle')}><i className="fa-solid fa-file-invoice" /> {t('crStatement')}</button>
            {canCreate && (open || loan.penalty.due > 0) && (
              <button type="button" className="acc-rp-btn" onClick={() => setForm('followup')}><i className="fa-solid fa-phone-volume" /> {t('crFollowUpAdd')}</button>
            )}
            {canCreate && (open || loan.penalty.due > 0) && (
              <button type="button" className="acc-rp-btn is-primary" onClick={() => setForm('collect')}>
                <i className="fa-solid fa-hand-holding-dollar" /> {t('crCollect')}
              </button>
            )}
            {canCreate && writtenOff && (
              <button type="button" className="acc-rp-btn is-primary" onClick={() => setForm('recover')}><i className="fa-solid fa-hand-holding-dollar" /> {t('crRecover')}</button>
            )}
          </span>
        </div>
      </Modal.Header>

      <Modal.Body>
        <div className="acc-ln-kpis">
          <div className="acc-ln-kpi is-main">
            <small>{t('lnOutstanding')}</small>
            <b>{money(loan.outstanding, cur)}</b>
            <span className="acc-ln-bar"><i style={{ width: `${paidPct}%` }} /></span>
            <em>{t('lnPaidOf').replace('{p}', String(paidPct))} · {money(loan.principal, cur)}</em>
          </div>
          <div className={`acc-ln-kpi${loan.closed ? ' is-done' : ''}`}>
            <small>{t('lnNextDue')}</small>
            {loan.closed ? <b><i className="fa-solid fa-circle-check" /> {t('lnClosed')}</b> : (
              <>
                <b>{loan.next ? money(loan.next.amount, cur) : '—'}</b>
                <em>{loan.next ? `${t('lnInstallmentNo')} ${loan.next.no} · ${showDate(loan.next.due_date)}` : ''}</em>
              </>
            )}
          </div>
          <div className={`acc-ln-kpi${loan.overdue_count || loan.penalty.due ? ' is-bad' : ''}`}>
            <small>{t('lnOverdue')}</small>
            <b>{loan.overdue_count ? money(loan.overdue_amount, cur) : '—'}</b>
            <em>
              {loan.overdue_count ? `${loan.overdue_count} ${t('lnInstallments')} · ${t('crDaysLateN').replace('{n}', String(loan.penalty.days_overdue))}` : t('crOnTime')}
              {loan.penalty.due > 0 && <><br />{t('crPenalty')} {money(loan.penalty.due, cur)}</>}
            </em>
          </div>
          <div className="acc-ln-kpi is-income">
            <small>{t('crIncomeEarned')}</small>
            <b>{money(loan.paid_interest + loan.upfront_fee + penalties + loan.paid_fee, cur)}</b>
            <em>{t('crIncomeSplit').replace('{i}', money(loan.paid_interest, cur)).replace('{f}', money(loan.upfront_fee + loan.paid_fee, cur))}{penalties > 0 ? ` · ${t('crPenalty')} ${money(penalties, cur)}` : ''}</em>
          </div>
        </div>

        <ClosureBanner contract={loan} onOpen={setOtherId} onRecover={() => setForm('recover')} onUndoWriteOff={undoWriteOff} onUndoRestructure={undoRestructure} />
        {toReturn.length > 0 && (
          <div className="cr-return-banner">
            <i className="fa-solid fa-box-open" />
            <span>
              <b>{t('crReturnTitle').replace('{n}', String(toReturn.length))}</b>
              <small>{toReturn.map((x) => x.description).join(' · ')}</small>
            </span>
            {canEdit && <button type="button" className="acc-rp-btn is-primary" onClick={() => returnCollaterals(toReturn)}><i className="fa-solid fa-rotate-left" /> {t('crReturnAll')}</button>}
          </div>
        )}

        <p className="acc-ln-meta">
          <span><i className="fa-solid fa-calendar-day" /> {t('crDisbursedOn')} {showDate(loan.start_date)}</span>
          {loan.treasury && <span><i className="fa-solid fa-building-columns" /> {loan.treasury.acountName}</span>}
          <span><i className="fa-solid fa-list-ol" /> {loan.paid_installments} / {loan.installments} {t('lnInstallments')}</span>
          {loan.application && <span><i className="fa-solid fa-file-pen" /> {loan.application.application_no}</span>}
          {loan.officer && <span><i className="fa-solid fa-user-tie" /> {loan.officer}</span>}
          {loan.penalty_rate > 0 && <span><i className="fa-solid fa-gavel" /> {t('crPenalty')} {loan.penalty_rate}% / {t('crDay')}{loan.grace_days ? ` · ${t('crGraceN').replace('{n}', String(loan.grace_days))}` : ''}</span>}
        </p>

        {/* ລູກຄ້າຊຳລະແນວໃດ: ໂອນເອງ / ທະນາຄານຕັດບັນຊີອັດຕະໂນມັດ + ບັນຊີທະນາຄານຂອງລູກຄ້າ */}
        <div className={`cr-repay${Number(loan.repay_mode) === REPAY_AUTO_DEBIT ? ' is-auto' : ''}`}>
          <i className={`fa-solid ${Number(loan.repay_mode) === REPAY_AUTO_DEBIT ? 'fa-building-columns' : 'fa-mobile-screen-button'}`} />
          <span>
            <b>{repaymentText({ ...loan, repay_account_no: null, repay_account_name: null }, t)}</b>
            <small>
              {loan.repay_account_no
                ? [loan.repay_bank && `${loan.repay_bank.abbr} ${loan.repay_bank.name_la}`, loan.repay_account_no, loan.repay_account_name].filter(Boolean).join(' · ')
                : t('crRepayNoAccount')}
            </small>
          </span>
          {canEdit && open && (
            <button type="button" className="acc-rp-btn" onClick={() => setForm('repayment')}>
              <i className={`fa-solid ${loan.repay_account_no ? 'fa-pen' : 'fa-plus'}`} /> {t(loan.repay_account_no ? 'edit' : 'crRepayAdd')}
            </button>
          )}
        </div>

        <DetailTabs<Tab> value={tab} onChange={setTab} tabs={[
          { key: 'timeline', icon: 'fa-timeline', label: t('crTlTab') },
          { key: 'schedule', icon: 'fa-table-list', label: t('lnSchedule'), count: loan.schedule.length },
          { key: 'payments', icon: 'fa-receipt', label: t('lnReceipts'), count: active.length },
          { key: 'penalty', icon: 'fa-gavel', label: t('crPenalty'), count: loan.penalty.rows.length },
          { key: 'followups', icon: 'fa-phone-volume', label: t('crFollowUps'), count: loan.collections.length },
          { key: 'security', icon: 'fa-address-card', label: t('crCustomerSecurity'), count: loan.collaterals.length + loan.guarantors.length },
          { key: 'documents', icon: 'fa-folder-open', label: t('crDocuments') },
          { key: 'manage', icon: 'fa-sliders', label: t('crManage') },
        ]}
        />

        {tab === 'timeline' && <PaymentTimeline contract={loan} onOpenContract={setOtherId} />}
        {tab === 'schedule' && <ScheduleTable rows={loan.schedule} principal={loan.principal} nextNo={loan.next?.no} />}
        {tab === 'payments' && (
          <PaymentsTable<ContractPayment> payments={loan.payments} currency={cur} onCancel={(p) => cancelPayment(p._uuid, p.number)} onPrint={(p) => setReceiptId(p._uuid)}
            badge={(p) => Number(p.payment_type) > 1 && (
              <span className={`cr-pay-type is-${p.payment_type}`}><i className={`fa-solid ${PAYMENT_TYPES[p.payment_type].icon}`} /> {t(PAYMENT_TYPES[p.payment_type].label)}</span>
            )}
          />
        )}
        {tab === 'penalty' && (
          <>
            {loan.waive_pending && (
              <div className="cr-waive-pending">
                <i className="fa-solid fa-hourglass-half" />
                <span>
                  <b>{t('crWaivePending').replace('{a}', money(loan.waive_pending.amount, cur))}</b>
                  <small>{[loan.waive_pending.reason, loan.waive_pending.by && `${t('crRequestedBy')} ${loan.waive_pending.by}`, moment(loan.waive_pending.at).format('DD/MM/YYYY HH:mm')].filter(Boolean).join(' · ')}</small>
                </span>
                {canEdit && loan.waive_pending.requested_by !== myUserId() && (
                  <>
                    <button type="button" className="acc-rp-btn is-danger" onClick={() => decideWaiver(false)}><i className="fa-solid fa-xmark" /> {t('crDecReject')}</button>
                    <button type="button" className="acc-rp-btn is-primary" onClick={() => decideWaiver(true)}><i className="fa-solid fa-check" /> {t('crDecApprove')}</button>
                  </>
                )}
                {loan.waive_pending.requested_by === myUserId() && <em>{t('crWaiveWaitOther')}</em>}
              </div>
            )}
            {canEdit && loan.penalty.due > 0 && !loan.waive_pending && (
              <div className="cr-tab-actions">
                <button type="button" className="acc-rp-btn" onClick={() => setForm('waive')}><i className="fa-solid fa-hand-holding-heart" /> {t('crWaive')}</button>
              </div>
            )}
            <PenaltyPanel state={loan.penalty} waivers={loan.waivers} currency={cur} rate={loan.penalty_rate} grace={loan.grace_days} onUndoWaiver={undoWaiver} />
          </>
        )}
        {tab === 'followups' && (
          <>
            <FollowUpList rows={loan.collections} />
            {loan.notices.length > 0 && (
              <section className="cr-notices">
                <h5>{t('crNoticesSent')}</h5>
                {loan.notices.map((n) => (
                  <div key={n._uuid} className="cr-notice">
                    <i className="fa-solid fa-bell" />
                    <span><b>{moment(n.sent_at).format('DD/MM/YYYY HH:mm')}</b> · {n.phone ?? ''}<small>{n.message}</small></span>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
        {tab === 'security' && (
          <div className="cr-split">
            <section>
              <h5>{t('crCollaterals')}</h5>
              <CollateralList rows={loan.collaterals} actions={paidOff && canEdit ? (x) => Number(x.status) === 1 && (
                <button type="button" onClick={() => returnCollaterals([x])} title={t('crReturn')} aria-label={t('crReturn')}><i className="fa-solid fa-rotate-left" /></button>
              ) : undefined}
              />
            </section>
            <section><h5>{t('crGuarantors')}</h5><GuarantorList rows={loan.guarantors} /></section>
          </div>
        )}
        {tab === 'documents' && <DocumentsPanel ownerType="loan" ownerId={loan._uuid} />}
        {tab === 'manage' && (
          <div className="cr-actions">
            {actions.map((a) => (
              <button key={a.key} type="button" className={`cr-action${a.danger ? ' is-danger' : ''}`} onClick={a.run}>
                <i className={`fa-solid ${a.icon}`} />
                <span><b>{a.label}</b><small>{a.hint}</small></span>
                <i className="fa-solid fa-chevron-right" />
              </button>
            ))}
          </div>
        )}
        {tab === 'security' && c && (
          <div className="cr-split">
            <InfoRows rows={[
              [t('faCode'), c.customer_code],
              [t('phone'), [c.phone, c.phone2].filter(Boolean).join(' · ')],
              [t('crIdNo'), c.id_no],
              [t('crAddress'), customerAddress(c)],
            ]}
            />
            <InfoRows rows={[
              [t('crOccupation'), [c.occupation, c.workplace].filter(Boolean).join(' · ')],
              [t('crMonthlyIncome'), c.monthly_income ? money(c.monthly_income, null) : ''],
              [t('crRisk'), <RiskChip level={c.risk_level} />],
            ]}
            />
          </div>
        )}
      </Modal.Body>

      {form === 'collect' && (
        <CollectForm contract={{ ...loan, name: c?.full_name ?? loan.counterparty }} onClose={() => setForm(null)}
          onSaved={(paymentId) => {
            changed();
            setTab('payments');
            if (paymentId) setReceiptId(paymentId);
          }}
        />
      )}
      {form === 'waive' && (
        <WaiveForm loanId={loan._uuid} title={`${loan.loan_code} · ${c?.full_name ?? ''}`} due={loan.penalty.due} currency={cur} onClose={() => setForm(null)} onSaved={changed} />
      )}
      {form === 'followup' && <FollowUpForm loanId={loan._uuid} title={`${loan.loan_code} · ${c?.full_name ?? ''}`} onClose={() => setForm(null)} onSaved={() => { changed(); setTab('followups'); }} />}
      {form === 'print' && <ContractPrint contract={loan} onClose={() => setForm(null)} />}
      {form === 'statement' && <StatementPrint contract={loan} onClose={() => setForm(null)} />}
      {form === 'voucher' && <DisbursementPrint contract={loan} onClose={() => setForm(null)} />}
      {form === 'repayment' && <RepaymentForm contract={loan} onClose={() => setForm(null)} onSaved={changed} />}
      {form === 'writeoff' && <WriteOffForm contract={loan} onClose={() => setForm(null)} onSaved={changed} />}
      {form === 'recover' && (
        <RecoverForm contract={loan} onClose={() => setForm(null)} onSaved={(paymentId) => { changed(); setTab('payments'); if (paymentId) setReceiptId(paymentId); }} />
      )}
      {form === 'restructure' && <RestructureForm contract={loan} onClose={() => setForm(null)} onSaved={(newId) => { changed(); if (newId) setOtherId(newId); }} />}
      {otherId && <ContractDetail id={otherId} onClose={() => setOtherId(null)} onChanged={changed} />}
      {receiptId && loan.payments.some((p) => p._uuid === receiptId) && (
        <ReceiptPrint contract={loan} payment={loan.payments.find((p) => p._uuid === receiptId)!} onClose={() => setReceiptId(null)} />
      )}
    </Modal>
  );
};

export default ContractDetail;
