import { Fragment, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import { periodLabel, toPeriod, useGetData } from '../hr/attendance/attendanceApi';
import { lineDeductions, payAmount, payMoney, useCompany, type PayCurrency, type PayrollLine, usePayMoney } from '../hr/payroll/payrollApi';
import { PayslipModal } from '../hr/payroll/Payslip';
import { extraPayGroups, extrasTitle, usePayBreakdown, type PayRow } from '../hr/payroll/payBreakdown';
import { MonthStepper } from '../hr/attendance/attendanceKit';
import { YearStepper } from '../account/setting/settingKit';
import type { MyPayPreview, MyPayslip, MyPayslipData } from './meApi';

/** ສະຖານະຂອງເງິນເດືອນເດືອນທີ່ເລືອກ: ຄາດຄະເນ / HR ກຳລັງກວດ / ຈ່າຍແລ້ວ */
const PREVIEW_STATUS: Record<MyPayPreview['status'], { label: string; hint: string; tone: string; icon: string }> = {
  estimate: { label: 'myPayEstimate', hint: 'myPayEstimateHint', tone: 'is-late', icon: 'fa-calculator' },
  draft: { label: 'myPayDraft', hint: 'myPayDraftHint', tone: 'is-leave', icon: 'fa-user-pen' },
  paid: { label: 'myPayPaid', hint: 'myPayPaidHint', tone: 'is-present', icon: 'fa-circle-check' },
};

/** ຍອດໂດຍຫຍໍ້ຂອງແຖວເງິນເດືອນ: ລວມກ່ອນຫັກ, ຫັກ (ປກສ + ອາກອນ + ອື່ນໆ + ເງິນເບີກ), ສຸດທິ */
const totalsOf = (line: PayrollLine) => ({ gross: line.gross, deducted: lineDeductions(line), net: line.net });

/**
 * ເງິນເດືອນຂອງຂ້ອຍ — ເງິນເດືອນເດືອນທີ່ເລືອກ (ຄາດຄະເນຈາກການເຂົ້າວຽກເຖິງມື້ນີ້ ຫຼື ຍອດທີ່ HR ກວດ / ຈ່າຍແລ້ວ) ພ້ອມເບິ່ງ
 * ລາຍລະອຽດເປັນສະລິບ; ສະລິບທີ່ຈ່າຍແລ້ວຂອງປີ — ກົດເບິ່ງ ແລະ ພິມໄດ້ (A5)
 */
const MyPay = () => {
  const t = useT();
  const [period, setPeriod] = useState(toPeriod(new Date()));
  const [year, setYear] = useState(moment().year());
  const [open, setOpen] = useState<{ payroll: { period: string; pay_date: string | null; currency?: PayCurrency }; line: PayrollLine; estimate?: boolean } | null>(null);
  const { data: preview, loading: previewLoading } = useGetData<MyPayPreview>('/payroll/me/preview', { month: period });
  const { data: slips, loading } = useGetData<MyPayslipData>('/payroll/me', { year });
  const company = useCompany();
  const fx = usePayMoney(preview?.currency);
  const breakdown = usePayBreakdown(fx.cur);
  const slipCompany = slips?.company ?? company;

  const status = preview ? PREVIEW_STATUS[preview.status] : null;
  const totals = preview ? totalsOf(preview.line) : null;
  // ທຸກລາຍການທີ່ໄດ້ຮັບ ແລະ ຖືກຫັກ (ແບບດຽວກັບສະລິບ) — ເງິນອຸດໜູນ ແລະ ສະຫວັດດີການແຍກເປັນກຸ່ມ
  const b = preview ? breakdown(preview.line) : null;
  const lineOf = (r: PayRow, tone: 'plus' | 'minus' | '' = '') => {
    const minus = tone === 'minus' || r.amount < 0;
    return (
      <li key={r.key} className={minus ? 'is-minus' : tone === 'plus' ? 'is-plus' : ''}>
        <span>{r.label}{r.sub && <small> · {r.sub}</small>}</span>
        <b>{minus ? '−' : tone === 'plus' ? '+' : ''}{fx.amount(Math.abs(r.amount))}</b>
      </li>
    );
  };
  const groupOf = (title: string, rows: PayRow[]) => rows.length > 0 && (
    <>
      <li className="is-group">{title}</li>
      {rows.map((r) => lineOf(r, 'plus'))}
    </>
  );

  return (
    <div className="acc-rp att-page my-page">
      <section className="my-card my-pay-now">
        <header>
          <h3><i className="fa-solid fa-wallet" /> {t('myPayMonth')} {periodLabel(period)}</h3>
          <MonthStepper period={period} onChange={setPeriod} />
        </header>
        {!preview || !status || !totals ? (
          <div className="text-center py-4"><Loader size="md" content={t('loadingDots')} vertical /></div>
        ) : (
          <div className={`my-pay-body${previewLoading ? ' is-refreshing' : ''}`}>
            <div className="my-pay-net">
              <span className={`att-state ${status.tone}`}><i className={`fa-solid ${status.icon}`} /> {t(status.label)}</span>
              <small>{t('payNet')}</small>
              <b>{fx.money(totals.net)}</b>
              <em>{t(status.hint)}{preview.pay_date ? ` · ${t('payPaidOn')} ${moment(preview.pay_date).format('DD/MM/YYYY')}` : ''}</em>
            </div>
            <ul className="my-pay-lines">
              {b && (
                <>
                  {b.base.map((r) => lineOf(r))}
                  {groupOf(t('alTitle'), b.allowances)}
                  {groupOf(t('wfTitle'), b.welfare)}
                  {extraPayGroups(b, t).map((g) => <Fragment key={g.title}>{groupOf(g.title, g.rows)}</Fragment>)}
                  {groupOf(extrasTitle(b, t), b.extras)}
                  {groupOf(t('rsExitPay'), b.exit)}
                  <li className="is-sub"><span>{t('payGross')}</span><b>{fx.amount(totals.gross)}</b></li>
                  {b.deductions.length > 0 && <li className="is-group">{t('payDeductions')}</li>}
                  {b.deductions.map((r) => lineOf(r, 'minus'))}
                  <li className="is-sub is-minus"><span>{t('payDeductionTotal')}</span><b>−{fx.amount(totals.deducted)}</b></li>
                  {b.employer.map((r) => (
                    <li key={r.key} className="is-note"><span><i className="fa-solid fa-building" /> {r.label} — {t('paySsoEmployerHint')}</span><b>{fx.amount(r.amount)}</b></li>
                  ))}
                </>
              )}
            </ul>
            <button type="button" className="acc-rp-btn" onClick={() => setOpen({ payroll: { period: preview.period, pay_date: preview.pay_date, currency: fx.cur }, line: preview.line, estimate: preview.status !== 'paid' })}>
              <i className="fa-solid fa-receipt" /> {t('myPaySeeSlip')}
            </button>
          </div>
        )}
      </section>

      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <h3 className="my-section-title"><i className="fa-solid fa-receipt" /> {t('myPayslips')}</h3>
          <div className="att-nav"><YearStepper year={year} onChange={setYear} max={moment().year()} /></div>
        </div>
      </div>
      {!slips ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : !slips.data.length ? (
        <div className="acc-class-empty"><i className="fa-solid fa-receipt" /><p>{t('myNoPayslips')}</p></div>
      ) : (
        <div className={`my-slips${loading ? ' is-refreshing' : ''}`}>
          {slips.data.map((slip: MyPayslip) => {
            const s = totalsOf(slip);
            return (
              <button key={slip._uuid} type="button" className="my-slip" onClick={() => setOpen({ payroll: { ...slip.payroll, currency: slip.currency }, line: slip })}>
                <span className="my-slip-month">
                  <b>{moment(`${slip.payroll.period}-01`).format('MM')}</b>
                  <small>{moment(`${slip.payroll.period}-01`).format('YYYY')}</small>
                </span>
                <span className="my-slip-text">
                  <b>{payMoney(s.net, slip.currency)}</b>
                  <small>{t('payGross')} {payAmount(s.gross, slip.currency)} · {t('payDeductionTotal')} {payAmount(s.deducted, slip.currency)}</small>
                  {slip.payroll.pay_date && <small>{t('payPaidOn')} {moment(slip.payroll.pay_date).format('DD/MM/YYYY')}</small>}
                </span>
                <i className="fa-solid fa-chevron-right" />
              </button>
            );
          })}
        </div>
      )}

      {open && (
        <PayslipModal payroll={open.payroll} line={open.line} company={slipCompany} onClose={() => setOpen(null)}
          notice={open.estimate ? <p className="my-form-warn my-slip-notice"><i className="fa-solid fa-circle-info" /> {t('myPaySlipEstimate')}</p> : undefined}
        />
      )}
    </div>
  );
};

export default MyPay;
