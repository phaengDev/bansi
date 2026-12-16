import { useState } from 'react';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { Notific } from '../../../utils/Notification';
import { getErrorMessage } from '../../../utils/useCRUD';
import { canEdit } from '../../../utils/localStorage';
import { putApi } from '../../../utils/configApi';
import { ReasonModal, YearStepper } from '../setting/settingKit';
import { refreshAccountingPending, useAccountingPending, type PendingPayroll } from '../accountingPending';
import { periodLabel, usePostData } from '../../hr/attendance/attendanceApi';
import { cycleOfPeriod, cycleText, isCalendarCycle, type Payroll, KIP, kipTotalOf, payMoney, totalByCurrency, usePayMoney } from '../../hr/payroll/payrollApi';
import PayrollPayModal from '../../hr/payroll/PayrollPayModal';
import PayrollDetail from '../../hr/payroll/PayrollDetail';
import PayrollHistory from '../../hr/payroll/PayrollHistory';
import { DeskEmpty, DeskItem, DeskSection, byWhen } from './deskKit';

/**
 * ຈ່າຍເງິນເດືອນ (ບັນທຶກບັນຊີປະຈຳວັນ → ວຽກຈາກ HR) — ໃບເງິນເດືອນທີ່ HR ສົ່ງມາ: ບັນຊີເບິ່ງລາຍຄົນ, ຢືນຢັນຈ່າຍ (ເລືອກບັນຊີທີ່ເງິນອອກ)
 * ຫຼື ສົ່ງຄືນ HR; ລຸ່ມ = ປະຫວັດການຈ່າຍຂອງປີ (ກົດແຖວ = ເປີດໃບ, ຍົກເລີກການຈ່າຍຢູ່ໃນນັ້ນ). ສະເພາະຜູ້ມີສິດເມນູ ບັນທຶກບັນຊີປະຈຳວັນ
 */
const SalaryPayPage = () => {
  const t = useT();
  const waiting = useAccountingPending()?.payrolls ?? [];
  const [year, setYear] = useState(moment().year());
  const { data, loading, reload } = usePostData<{ data: Payroll[] }>('/accounting/payroll/fetch', { year });
  const [openId, setOpenId] = useState<number | null>(null);
  const [action, setAction] = useState<{ kind: 'pay' | 'return'; row: PendingPayroll } | null>(null);
  const fx = usePayMoney();

  const changed = () => {
    refreshAccountingPending();
    reload();
  };
  const returnToHr = async (row: PendingPayroll, note: string) => {
    try {
      await putApi(`/payroll/return/${btoa(String(row._uuid))}`, { note });
      Notific.success('payReturned');
      changed();
      return true;
    } catch (error) {
      Notific.error(getErrorMessage(error));
      return false;
    }
  };

  if (openId) return <PayrollDetail id={openId} mode="accounting" onBack={() => setOpenId(null)} onChanged={changed} />;

  const paid = data?.data ?? [];
  const sum = <T,>(rows: T[], pick: (row: T) => number) => rows.reduce((n, row) => n + pick(row), 0);
  return (
    <div className={`acc-rp${loading ? ' is-refreshing' : ''}`}>
      <div className="acc-rp-kpis">
        <div className="acc-rp-kpi is-main">
          <small>{t('payStatusSubmitted')}</small>
          <b>{totalByCurrency(waiting, (p) => p.total_net, fx.cur)}</b>
          <em>{waiting.length} {t('deskDocs')}</em>
        </div>
        <div className="acc-rp-kpi">
          <small>{t('payYrPaid')} {year}</small>
          <b>{totalByCurrency(paid, (p) => p.total_net, fx.cur)}</b>
          <em className="is-flat">{paid.length} {t('payHistTimes')}</em>
        </div>
        <div className="acc-rp-kpi">
          <small>{t('paySso')} {year}</small>
          <b>{payMoney(sum(paid, (p) => kipTotalOf(p, 'total_sso_employee') + kipTotalOf(p, 'total_sso_employer')), KIP)}</b>
          <em className="is-flat">{t('deskToRemit')}</em>
        </div>
        <div className="acc-rp-kpi">
          <small>{t('payTax')} {year}</small>
          <b>{payMoney(sum(paid, (p) => kipTotalOf(p, 'total_tax')), KIP)}</b>
          <em className="is-flat">{t('deskToRemit')}</em>
        </div>
      </div>

      <DeskSection icon="fa-hourglass-half" title={t('deskPayrollWaiting')} count={waiting.length}>
        {!waiting.length ? <DeskEmpty text={t('deskNoPayroll')} /> : (
          <ul className="acc-desk-list">
            {waiting.map((p) => {
              const cycle = cycleOfPeriod(p.period, 0, p);
              return (
                <DeskItem key={p._uuid} tone="violet" icon="fa-money-check-dollar" label={t('payNetTotal')} amount={payMoney(p.total_net, p.currency)}
                  title={<>{t('accountAppPayroll')} {periodLabel(p.period)}{!isCalendarCycle(cycle) && <small className="acc-desk-cycle"> · {cycleText(cycle)}</small>}</>}
                  detail={[
                    // ອາກອນ / ປກສ ເປັນກີບ (ນຳສົ່ງລັດ) — ໃບສະກຸນອື່ນຈຶ່ງມີສັນຍາລັກທັງສອງ
                    `${p.employees} ${t('hrPeople')}`, `${t('payGross')} ${payMoney(p.total_gross, p.currency)}`, `${t('payTax')} ${payMoney(kipTotalOf(p, 'total_tax'), KIP)}`,
                    `${t('paySso')} ${payMoney(kipTotalOf(p, 'total_sso_employee') + kipTotalOf(p, 'total_sso_employer'), KIP)}`,
                    p.total_advance_deduction > 0 && `${t('payAdvanceShort')} ${payMoney(p.total_advance_deduction, p.currency)}`,
                  ].filter(Boolean).join(' · ')}
                  by={<><i className="fa-solid fa-paper-plane" /> {byWhen(p.submitted_by, p.submittedAt)}</>}
                >
                  <button type="button" className="acc-rp-btn" onClick={() => setOpenId(p._uuid)}><i className="fa-solid fa-list" /> {t('deskView')}</button>
                  <button type="button" className="acc-rp-btn is-danger" disabled={!canEdit} onClick={() => setAction({ kind: 'return', row: p })}><i className="fa-solid fa-reply" /> {t('payReturnToHr')}</button>
                  <button type="button" className="acc-rp-btn is-primary" disabled={!canEdit} onClick={() => setAction({ kind: 'pay', row: p })}><i className="fa-solid fa-money-bill-transfer" /> {t('payConfirmPay')}</button>
                </DeskItem>
              );
            })}
          </ul>
        )}
      </DeskSection>

      <DeskSection icon="fa-clock-rotate-left" title={t('payViewHistory')} tools={<YearStepper year={year} onChange={setYear} max={moment().year()} />}>
        {data && <PayrollHistory rows={paid} onOpen={setOpenId} />}
      </DeskSection>

      {action?.kind === 'pay' && <PayrollPayModal payroll={action.row} onClose={() => setAction(null)} onPaid={changed} />}
      {action?.kind === 'return' && (
        <ReasonModal title={`${t('payReturnToHr')} · ${periodLabel(action.row.period)}`} hint={t('payReturnHint')} icon="fa-reply"
          label={t('payReturnReason')} submitLabel={t('payReturnToHr')} onClose={() => setAction(null)} onSubmit={(note) => returnToHr(action.row, note)}
        />
      )}
    </div>
  );
};

export default SalaryPayPage;
