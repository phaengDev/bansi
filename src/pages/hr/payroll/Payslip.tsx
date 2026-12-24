import { Fragment, forwardRef, useRef, type ReactNode } from 'react';
import { Button, Modal } from 'rsuite';
import moment from 'moment';
import { useT } from '../../../context/LanguageContext';
import { minutesText, periodLabel } from '../attendance/attendanceApi';
import type { Company } from '../hrApi';
import { printElementByFrame } from '../../../utils/Print';
import { cycleOfPeriod, cycleText, isCalendarCycle, lineDeductions, type Payroll, type PayrollLine, usePayMoney } from './payrollApi';
import { extraPayGroups, extrasTitle, usePayBreakdown, type PayRow } from './payBreakdown';

/** ສິ່ງທີ່ສະລິບໃຊ້ຈາກໃບເງິນເດືອນ — ເດືອນ ແລະ ວັນຈ່າຍ (ສະລິບຂອງຕົນເອງ / ຄາດຄະເນ ບໍ່ມີໃບເຕັມ) */
type SlipPayroll = Pick<Payroll, 'period' | 'pay_date' | 'start_date' | 'end_date' | 'currency'>;
/** ບໍລິສັດຫົວສະລິບ — ຊື່ + ໂລໂກ້ */
type SlipCompany = Pick<Company, 'name_la' | 'name_en' | 'logo_url'>;

/** ພິມສະລິບເງິນເດືອນ — A5 ໜຶ່ງຄົນຕໍ່ໜ້າ */
export const PAYSLIP_PRINT_CSS = `
  @page { size: A5 portrait; margin: 10mm; }
  html, body { background: #fff !important; margin: 0; padding: 0; }
  .pay-print-area { display: block !important; }
  .pay-slip { box-shadow: none !important; border: 1px solid #d5dee6 !important; margin: 0 auto; max-width: 100%; break-inside: avoid; }
  .pay-slip + .pay-slip { break-before: page; margin-top: 0; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
`;

/** ສະລິບເງິນເດືອນຂອງ 1 ຄົນ */
export const Payslip = forwardRef<HTMLDivElement, { payroll: SlipPayroll; line: PayrollLine; company: SlipCompany | null }>(
  ({ payroll, line, company }, ref) => {
    const t = useT();
    const fx = usePayMoney(payroll.currency);
    // ທຸກລາຍການທີ່ໄດ້ຮັບ / ຖືກຫັກ ແບ່ງກຸ່ມ (ເງິນອຸດໜູນ, ສະຫວັດດີການ …) — ແບບດຽວກັບຟອມແກ້ ແລະ ເງິນເດືອນຂອງຂ້ອຍ
    const b = usePayBreakdown(fx.cur)(line);
    const rowOf = (r: PayRow) => (
      <div key={r.key} className="pay-slip-row">
        <span>{r.label}{r.sub && <small> · {r.sub}</small>}</span>
        <b>{fx.amount(r.amount)}</b>
      </div>
    );
    const group = (title: string, rows: PayRow[]) => (rows.length ? (
      <>
        <div className="pay-slip-group">{title}</div>
        {rows.map(rowOf)}
      </>
    ) : null);
    const deductions = lineDeductions(line);
    return (
      <div ref={ref} className="pay-slip">
        <header className="pay-slip-head">
          {company?.logo_url && <img src={company.logo_url} alt="" />}
          <span>
            <b>{company?.name_la ?? ''}</b>
            {company?.name_en && <small>{company.name_en}</small>}
          </span>
          <em>
            <b>{t('paySlip')}</b>
            <small>
              {periodLabel(payroll.period)}
              {!isCalendarCycle(cycleOfPeriod(payroll.period, 0, payroll)) && ` (${cycleText(cycleOfPeriod(payroll.period, 0, payroll))})`}
              {payroll.pay_date ? ` · ${t('payPaidOn')} ${moment(payroll.pay_date).format('DD/MM/YYYY')}` : ''}
            </small>
          </em>
        </header>
        <section className="pay-slip-person">
          <div><small>{t('hrEmployee')}</small><b>{line.employee_name}</b><span>{line.emp_code}</span></div>
          <div><small>{t('hrDepartment')} / {t('hrPosition')}</small><b>{line.department_name ?? '—'}</b><span>{line.position_name ?? ''}</span></div>
          <div><small>{t('paySalaryAccount')}</small><b>{line.bank_name ?? '—'}</b><span>{line.bank_account_no ?? ''}</span></div>
        </section>
        <section className="pay-slip-days">
          <span><b>{line.employed_days}/{line.workdays}</b> {t('attWorkdays')}</span>
          <span><b>{line.present_days}</b> {t('attStatePresent')}</span>
          <span><b>{line.absent_days + line.unpaid_days}</b> {t('attStateAbsent')}</span>
          <span><b>{line.leave_days}</b> {t('attStateLeave')}</span>
          <span><b>{minutesText(line.late_minutes, t)}</b> {t('attLateEarly')}</span>
          {Number(line.late_leave_days) > 0 && <span><b>{line.late_leave_days}</b> {t('payLateLeaveDays')}</span>}
        </section>
        <section className="pay-slip-cols">
          <div>
            <h5>{t('payEarnings')}</h5>
            {b.base.map(rowOf)}
            {group(t('alTitle'), b.allowances)}
            {group(t('wfTitle'), b.welfare)}
            {extraPayGroups(b, t).map((g) => <Fragment key={g.title}>{group(g.title, g.rows)}</Fragment>)}
            {b.extras.length > 0 && group(extrasTitle(b, t), b.extras)}
            {b.exit.length > 0 && group(t('rsExitPay'), b.exit)}
            <div className="pay-slip-row is-total"><span>{t('payGross')}</span><b>{fx.amount(line.gross)}</b></div>
          </div>
          <div>
            <h5>{t('payDeductions')}</h5>
            {b.deductions.map(rowOf)}
            {!deductions && <div className="pay-slip-row"><span>—</span><b>0</b></div>}
            <div className="pay-slip-row is-total"><span>{t('payDeductionTotal')}</span><b>{fx.amount(deductions)}</b></div>
            {b.employer.map((r) => (
              <p key={r.key} className="pay-slip-employer"><i className="fa-solid fa-building" /> {r.label} {fx.amount(r.amount)} — {t('paySsoEmployerHint')}</p>
            ))}
          </div>
        </section>
        <footer className="pay-slip-net">
          <span>{t('payNet')}</span>
          <b>{fx.money(line.net)}</b>
        </footer>
        {line.note && <p className="pay-slip-note"><i className="fa-regular fa-note-sticky" /> {line.note}</p>}
      </div>
    );
  }
);
Payslip.displayName = 'Payslip';

/**
 * ເບິ່ງສະລິບໃນກ່ອງ + ພິມ (A5) — ໃຊ້ຮ່ວມກັນລະຫວ່າງໜ້າໃບເງິນເດືອນຂອງ HR ແລະ ເງິນເດືອນຂອງຂ້ອຍ.
 * notice = ແຖບແຈ້ງເທິງສະລິບ (ເຊັ່ນ ຍອດຄາດຄະເນ ຍັງບໍ່ແມ່ນຍອດຈ່າຍແທ້)
 */
export const PayslipModal = ({ payroll, line, company, notice, onClose }: {
  payroll: SlipPayroll;
  line: PayrollLine;
  company: SlipCompany | null;
  notice?: ReactNode;
  onClose: () => void;
}) => {
  const t = useT();
  const slipRef = useRef<HTMLDivElement>(null);
  return (
    <Modal open onClose={onClose} size="sm" className="pay-slip-modal">
      <Modal.Body>
        {notice}
        <Payslip ref={slipRef} payroll={payroll} line={line} company={company} />
      </Modal.Body>
      <Modal.Footer>
        <Button appearance="default" onClick={onClose}>{t('close')}</Button>
        <Button appearance="primary" onClick={() => slipRef.current && printElementByFrame(slipRef.current, PAYSLIP_PRINT_CSS)}>
          <i className="fa-solid fa-print" /> {t('print')}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};
