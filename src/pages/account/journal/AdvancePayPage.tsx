import { useState } from 'react';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { Notific } from '../../../utils/Notification';
import { getErrorMessage } from '../../../utils/useCRUD';
import { canEdit } from '../../../utils/localStorage';
import ViewSwitch, { type ViewOption } from '../../../components/Elements/ViewSwitch';
import { ListState, ReasonModal, YearStepper } from '../setting/settingKit';
import { refreshAccountingPending, useAccountingPending, type PendingAdvance, type PendingRepayment } from '../accountingPending';
import { fullName } from '../../hr/hrApi';
import { HrAvatar } from '../../hr/hrKit';
import { useBranchView } from '../../hr/branch/branchKit';
import { periodLabel, usePostData } from '../../hr/attendance/attendanceApi';
import { accountText, payAmount, payMoney, totalByCurrency, usePayMoney } from '../../hr/payroll/payrollApi';
import { ADV_ACTIVE, advanceApi, outstandingText, type OutstandingAdvances, type PaidAdvance } from '../../hr/payroll/advanceApi';
import { AdvancePayModal, AdvanceStatusPill, ConfirmRepaymentModal } from '../../hr/payroll/advanceKit';
import AdvanceDetail from '../../hr/payroll/AdvanceDetail';
import AdvanceRepayments from '../../hr/payroll/AdvanceRepayments';
import { DeskEmpty, DeskItem, DeskSection, byWhen } from './deskKit';

type View = 'waiting' | 'paid' | 'repaid';
const VIEWS: ViewOption<View>[] = [
  { key: 'waiting', icon: 'fa-hourglass-half', label: 'deskWaiting' },
  { key: 'paid', icon: 'fa-money-bill-transfer', label: 'deskAdvancePaid' },
  { key: 'repaid', icon: 'fa-clock-rotate-left', label: 'advRepayHistory' },
];

type Action =
  | { kind: 'pay'; row: PendingAdvance }
  | { kind: 'confirm' | 'reject'; row: PendingRepayment };

/**
 * ເງິນເບີກ / ຮັບຄືນ (ບັນທຶກບັນຊີປະຈຳວັນ → ວຽກຈາກ HR) — ບັນຊີຈ່າຍເງິນເບີກທີ່ HR ອະນຸມັດ ແລະ ຢືນຢັນເງິນທີ່ພະນັກງານສົ່ງຄືນເຂົ້າບັນຊີ
 * (ຫຼື ບໍ່ຮັບ), ພ້ອມປະຫວັດການຈ່າຍ ແລະ ການສົ່ງຄືນຂອງປີ. ສະເພາະຜູ້ມີສິດເມນູ ບັນທຶກບັນຊີປະຈຳວັນ
 */
const AdvancePayPage = () => {
  const t = useT();
  const branches = useBranchView();
  const pending = useAccountingPending();
  const advances = pending?.advances ?? [];
  const repayments = pending?.repayments ?? [];
  const [view, setView] = useState<View>('waiting');
  const [year, setYear] = useState(moment().year());
  const { data, loading, reload } = usePostData<{ data: PaidAdvance[]; outstanding: OutstandingAdvances }>('/accounting/advance/fetch', { year });
  const [action, setAction] = useState<Action | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  // ເງິນເບີກເປັນສະກຸນເງິນເດືອນຂອງແຕ່ລະຄົນ — ຍອດລວມແຍກຕາມສະກຸນ
  const fx = usePayMoney();

  const changed = () => {
    refreshAccountingPending();
    reload();
  };
  const reject = async (row: PendingRepayment, note: string) => {
    try {
      await advanceApi.rejectRepayment(row, note);
      Notific.success('advRepayRejected');
      changed();
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    }
  };
  const unpay = (row: PaidAdvance) => Notific.confirm(`${t('advUnpayConfirm')} ${row.number ?? ''}`, async () => {
    try {
      await advanceApi.unpay(row);
      Notific.success('saveSuccessDone');
      changed();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });

  const paid = data?.data ?? [];
  return (
    <div className={`acc-rp${loading ? ' is-refreshing' : ''}`}>
      <div className="acc-rp-kpis">
        <div className="acc-rp-kpi is-main">
          <small>{t('advOutstanding')}</small>
          <b>{outstandingText(data?.outstanding, fx.cur)}</b>
          <em>{t('advPostAccount')}</em>
        </div>
        <div className="acc-rp-kpi">
          <small>{t('deskAdvancePay')}</small>
          <b>{totalByCurrency(advances, (a) => a.amount, fx.cur)}</b>
          <em className="is-flat">{advances.length} {t('deskDocs')}</em>
        </div>
        <div className="acc-rp-kpi">
          <small>{t('deskRepay')}</small>
          <b>{totalByCurrency(repayments, (r) => r.amount, fx.cur)}</b>
          <em className="is-flat">{repayments.length} {t('deskDocs')}</em>
        </div>
        <div className="acc-rp-kpi">
          <small>{t('payYrPaid')} {year}</small>
          <b>{totalByCurrency(paid, (a) => a.amount, fx.cur)}</b>
          <em className="is-flat">{paid.length} {t('payHistTimes')}</em>
        </div>
      </div>

      <div className="acc-desk-bar">
        <ViewSwitch views={VIEWS} value={view} onChange={setView} label="payViewLabel" />
        {view !== 'waiting' && <YearStepper year={year} onChange={setYear} max={moment().year()} />}
      </div>

      {view === 'waiting' && (
        <>
          <DeskSection icon="fa-money-bill-transfer" title={t('deskAdvancePay')} count={advances.length}>
            {!advances.length ? <DeskEmpty text={t('deskNoAdvance')} /> : (
              <ul className="acc-desk-list">
                {advances.map((a) => (
                  <DeskItem key={a._uuid} tone="gold" icon="fa-hand-holding-dollar" label={t('advAmount')} amount={payMoney(a.amount, a.currency)} title={a.employee || '—'}
                    detail={`${payAmount(a.monthly_deduction, a.currency)} × ${a.installments} ${t('advMonths')} · ${t('advStartPeriod')} ${periodLabel(a.start_period)}${a.reason ? ` · ${a.reason}` : ''}`}
                    by={<><i className="fa-solid fa-circle-check" /> {byWhen(a.approved_by, a.approvedAt)}</>}
                  >
                    <button type="button" className="acc-rp-btn is-primary" disabled={!canEdit} onClick={() => setAction({ kind: 'pay', row: a })}><i className="fa-solid fa-money-bill-transfer" /> {t('advPay')}</button>
                  </DeskItem>
                ))}
              </ul>
            )}
          </DeskSection>
          <DeskSection icon="fa-hand-holding-dollar" title={t('deskRepay')} count={repayments.length}>
            {!repayments.length ? <DeskEmpty text={t('deskNoRepay')} /> : (
              <ul className="acc-desk-list">
                {repayments.map((r) => (
                  <DeskItem key={r._uuid} tone="emerald" icon="fa-money-bill-wave" label={t('advRepayAmount')} amount={payMoney(r.amount, r.currency)} title={r.employee || '—'}
                    detail={`${[r.number, moment(r.repay_date).format('DD/MM/YYYY'), r.note].filter(Boolean).join(' · ')} · ${t('advBalance')} ${payAmount(r.left, r.currency)}`}
                    by={<><i className="fa-solid fa-user-pen" /> {r.recorded_by ?? '—'}</>}
                  >
                    <button type="button" className="acc-rp-btn" onClick={() => setOpenId(r.advance_id)}><i className="fa-solid fa-clock-rotate-left" /> {t('advHistoryShort')}</button>
                    <button type="button" className="acc-rp-btn is-danger" disabled={!canEdit} onClick={() => setAction({ kind: 'reject', row: r })}><i className="fa-solid fa-xmark" /> {t('advRepayReject')}</button>
                    <button type="button" className="acc-rp-btn is-primary" disabled={!canEdit} onClick={() => setAction({ kind: 'confirm', row: r })}><i className="fa-solid fa-check" /> {t('advConfirmRepay')}</button>
                  </DeskItem>
                ))}
              </ul>
            )}
          </DeskSection>
        </>
      )}

      {view === 'paid' && (
        <ListState loading={!data && loading} empty={!paid.length} icon="fa-money-bill-transfer">
          <div className="acc-gl-group">
            <div className="acc-rp-scroll">
              <table className="acc-gl-table hr-table att-table">
                <thead>
                  <tr>
                    <th>{t('payDate')}</th>
                    <th>{t('hrEmployee')}</th>
                    <th className="is-num">{t('advAmount')}</th>
                    <th className="is-num">{t('advBalance')}</th>
                    <th>{t('payAccount')}</th>
                    <th>{t('status')}</th>
                    <th>{t('payHistBy')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {paid.map((a) => (
                    <tr key={a._uuid} className="is-click" onClick={() => setOpenId(a._uuid)}>
                      <td><b>{moment(a.pay_date).format('DD/MM/YYYY')}</b><small className="acc-gl-ref d-block">{a.number}</small></td>
                      <td>
                        <span className="hr-person">
                          <HrAvatar url={a.employee?.profile_url} name={a.employee?.first_name} />
                          <span><b>{fullName(a.employee) || '—'}</b><small className="acc-gl-ref">{branches.lineOf(a.employee)}</small></span>
                        </span>
                      </td>
                      <td className="is-num"><b>{payMoney(a.amount, a.currency)}</b></td>
                      <td className={`is-num${a.balance > 0 ? ' pay-minus' : ''}`}>{a.balance > 0 ? payAmount(a.balance, a.currency) : '—'}</td>
                      <td>{accountText(a.account) || '—'}</td>
                      <td><AdvanceStatusPill status={a.status} /></td>
                      <td>{a.paid_by ?? '—'}</td>
                      <td className="lv-actions" onClick={(e) => e.stopPropagation()}>
                        {canEdit && Number(a.status) === ADV_ACTIVE && a.repaid === 0 && (
                          <button type="button" className="lv-act is-reject" title={t('advUnpay')} aria-label={t('advUnpay')} onClick={() => unpay(a)}><i className="fa-solid fa-rotate-left" /></button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </ListState>
      )}

      {view === 'repaid' && <AdvanceRepayments year={year} handlesMoney onChanged={changed} />}

      {action?.kind === 'pay' && <AdvancePayModal advance={action.row} who={action.row.employee} onClose={() => setAction(null)} onSaved={changed} />}
      {action?.kind === 'confirm' && <ConfirmRepaymentModal repayment={action.row} who={action.row.employee} onClose={() => setAction(null)} onSaved={changed} />}
      {action?.kind === 'reject' && (
        <ReasonModal title={t('advRepayReject')} hint={t('advRepayRejectHint')} icon="fa-xmark"
          label={t('payReturnReason')} submitLabel={t('advRepayReject')} onClose={() => setAction(null)} onSubmit={(note) => reject(action.row, note)}
        />
      )}
      {openId && <AdvanceDetail id={openId} handlesMoney onClose={() => setOpenId(null)} onChanged={changed} />}
    </div>
  );
};

export default AdvancePayPage;
