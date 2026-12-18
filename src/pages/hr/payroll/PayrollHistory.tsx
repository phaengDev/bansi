import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { useDateNames } from '../../../utils/dateNames';
import { PAID, accountText, cycleOfPeriod, cycleText, employeeDeductions, isCalendarCycle, isKip, type Payroll, payAmount, payMoney, totalByCurrency, usePayCurrency } from './payrollApi';
import { CurrencyChip } from './payCurrencyKit';

/**
 * ປະຫວັດການຈ່າຍເງິນເດືອນຂອງປີ (ຈ່າຍແລ້ວເທົ່ານັ້ນ, ໃໝ່ສຸດກ່ອນ) — ໃຊ້ຮ່ວມ: ໜ້າຈ່າຍເງິນເດືອນຂອງບັນຊີ ແລະ ໜ້າເງິນເດືອນຂອງ HR
 * ໃນບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ (ບໍ່ມີບັນຊີທີ່ຈ່າຍ = ບໍ່ມີຖັນນັ້ນ). ກົດແຖວ = ເປີດໃບເງິນເດືອນ (ລາຍຄົນ, ສະລິບ, Excel)
 */
const PayrollHistory = ({ rows, onOpen }: { rows: Payroll[]; onOpen: (id: number) => void }) => {
  const t = useT();
  const { monthName } = useDateNames();
  const paid = rows.filter((r) => Number(r.status) === PAID)
    .sort((a, b) => String(b.pay_date).localeCompare(String(a.pay_date)) || b.period.localeCompare(a.period));
  const company = usePayCurrency();
  /** ລວມທ້າຍຕາຕະລາງ — ໃບຕ່າງສະກຸນ (ປ່ຽນສະກຸນກາງປີ) ລວມແຍກຕາມສະກຸນ */
  const sum = (pick: (r: Payroll) => number, symbol = false) => totalByCurrency(paid, pick, company, symbol);

  const hasAccount = paid.some((r) => r.account);

  if (!paid.length) return <div className="acc-class-empty"><i className="fa-solid fa-clock-rotate-left" /><p>{t('payHistNone')}</p></div>;
  return (
    <div className="pay-yr">
      <section className="pay-yr-card">
        <div className="pay-yr-scroll">
          <table className="pay-yr-table">
            <thead>
              <tr>
                <th>{t('payDate')}</th>
                <th>{t('payHistMonth')}</th>
                <th>{t('hrPeople')}</th>
                <th>{t('payGross')}</th>
                <th>{t('payDeductionTotal')}</th>
                <th>{t('payNet')}</th>
                {hasAccount && <th className="is-text">{t('payHistAccount')}</th>}
                <th className="is-text">{t('payHistBy')}</th>
              </tr>
            </thead>
            <tbody>
              {paid.map((r) => {
                const cycle = cycleOfPeriod(r.period, 0, r);
                const deductions = employeeDeductions(r);
                return (
                  <tr key={r._uuid} className="is-click" onClick={() => onOpen(r._uuid)}>
                    <td><b>{moment(r.pay_date).format('DD/MM/YYYY')}</b><small>{r.number}</small></td>
                    <td><b>{monthName(r.period)}</b>{!isKip(r.currency) && <> <CurrencyChip currency={r.currency} /></>}{!isCalendarCycle(cycle) && <small>{cycleText(cycle)}</small>}</td>
                    <td>{r.employees}</td>
                    <td>{payAmount(r.total_gross, r.currency)}</td>
                    <td className="is-minus">{deductions ? `−${payAmount(deductions, r.currency)}` : '0'}</td>
                    <td className="is-net">{payMoney(r.total_net, r.currency)}</td>
                    {hasAccount && <td className="is-text">{accountText(r.account) || '—'}</td>}
                    <td className="is-text">{r.paid_by ?? '—'}{r.paidAt && <small>{moment(r.paidAt).format('DD/MM/YYYY HH:mm')}</small>}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>{t('total')} · {paid.length} {t('payHistTimes')}</td>
                <td>{sum((r) => r.total_gross)}</td>
                <td className="is-minus">−{sum(employeeDeductions)}</td>
                <td className="is-net">{sum((r) => r.total_net, true)}</td>
                <td colSpan={hasAccount ? 2 : 1} />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
};

export default PayrollHistory;
