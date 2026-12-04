import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { useDateNames } from '../../../utils/dateNames';
import { PAID, cycleOfPeriod, cycleText, employeeDeductions, isCalendarCycle, kip, type Payroll } from './payrollApi';

/**
 * ປະຫວັດການຈ່າຍເງິນເດືອນຂອງປີ (ຈ່າຍແລ້ວເທົ່ານັ້ນ, ໃໝ່ສຸດກ່ອນ) — ບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ ໃຊ້ເປັນຫຼັກຖານການຈ່າຍແທນລາຍຈ່າຍ.
 * ກົດແຖວ = ເປີດໃບເງິນເດືອນ (ລາຍຄົນ, ສະລິບ, Excel)
 */
const PayrollHistory = ({ rows, onOpen }: { rows: Payroll[]; onOpen: (id: number) => void }) => {
  const t = useT();
  const { monthName } = useDateNames();
  const paid = rows.filter((r) => Number(r.status) === PAID)
    .sort((a, b) => String(b.pay_date).localeCompare(String(a.pay_date)) || b.period.localeCompare(a.period));
  const sum = (pick: (r: Payroll) => number) => paid.reduce((n, r) => n + (Number(pick(r)) || 0), 0);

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
                <th>{t('payHistBy')}</th>
              </tr>
            </thead>
            <tbody>
              {paid.map((r) => {
                const cycle = cycleOfPeriod(r.period, 0, r);
                const deductions = employeeDeductions(r);
                return (
                  <tr key={r._uuid} className="is-click" onClick={() => onOpen(r._uuid)}>
                    <td><b>{moment(r.pay_date).format('DD/MM/YYYY')}</b><small>{r.number}</small></td>
                    <td><b>{monthName(r.period)}</b>{!isCalendarCycle(cycle) && <small>{cycleText(cycle)}</small>}</td>
                    <td>{r.employees}</td>
                    <td>{kip(r.total_gross)}</td>
                    <td className="is-minus">{deductions ? `−${kip(deductions)}` : '0'}</td>
                    <td className="is-net">₭ {kip(r.total_net)}</td>
                    <td>{r.paid_by ?? '—'}{r.paidAt && <small>{moment(r.paidAt).format('DD/MM/YYYY HH:mm')}</small>}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>{t('total')} · {paid.length} {t('payHistTimes')}</td>
                <td>{kip(sum((r) => r.total_gross))}</td>
                <td className="is-minus">−{kip(sum(employeeDeductions))}</td>
                <td className="is-net">₭ {kip(sum((r) => r.total_net))}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
};

export default PayrollHistory;
