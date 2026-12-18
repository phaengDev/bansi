import { useState } from 'react';
import moment from 'moment';
import { postApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canCreate } from '../../../utils/localStorage';
import { useT } from '../../../context/LanguageContext';
import { ListState } from '../../account/setting/settingKit';
import { periodLabel } from '../attendance/attendanceApi';
import { KIP, PAID, SUBMITTED, accountText, kipTotalOf, cycleOfPeriod, cycleText, employeeDeductions, isCalendarCycle, isKip, payrollState, usePayrolls, type Payroll, type PayCurrency, usePayMoney, usePayCurrency, totalByCurrency, kipValueOf, payAmount, payMoney } from './payrollApi';
import { CurrencyChip } from './payCurrencyKit';
import ViewSwitch, { useSavedView, type ViewOption } from '../../../components/Elements/ViewSwitch';
import { useDateNames } from '../../../utils/dateNames';
import { useHrPays } from '../../account/accountMenus';
import PayrollHistory from './PayrollHistory';

/** ແຖວໃນປຶ້ມ — ຊື່ ……… ຈຳນວນ */
const BookLine = ({ label, amount, tone }: { label: string; amount: string; tone?: 'minus' | 'total' }) => (
  <span className={`pay-book-line${tone ? ` is-${tone}` : ''}`}>
    <span>{label}</span>
    <i aria-hidden="true" />
    <b>{amount}</b>
  </span>
);

/**
 * ໜ້າຂອງປຶ້ມເງິນເດືອນ 1 ໃບ — ກົດ = ເປີດລາຍລະອຽດ; ສະຖານະເປັນກາປະທັບ (ຈ່າຍແລ້ວ / ລໍຖ້າບັນຊີຈ່າຍ / ຮ່າງ);
 * showCurrency = ບອກສະກຸນ (ເດືອນທີ່ມີຫຼາຍໃບ ຫຼື ໃບທີ່ບໍ່ແມ່ນກີບ)
 */
const PayrollBook = ({ run, showCurrency, onOpen }: { run: Payroll; showCurrency: boolean; onOpen: () => void }) => {
  const t = useT();
  const hrPays = useHrPays();
  const { monthName } = useDateNames();
  const state = payrollState(run.status, hrPays);
  const paid = state.key === 'paid';
  const cycle = cycleOfPeriod(run.period, 0, run);
  const deductions = employeeDeductions(run);
  const fx = usePayMoney(run.currency);
  return (
    <button type="button" className={`pay-book is-${state.key}`} onClick={onOpen}
      aria-label={`${monthName(run.period)}${showCurrency ? ` ${run.currency?.code ?? ''}` : ''} · ${fx.money(run.total_net)}`}
    >
      <span className="pay-book-stamp">
        <i className={`fa-solid ${state.icon}`} /> {t(state.label)}
      </span>
      <span className="pay-book-head">
        <small>{t('payBook')}{showCurrency && <CurrencyChip currency={run.currency} />}</small>
        <b>{monthName(run.period)}</b>
        <em>{run.employees} {t('hrPeople')} · {run.workdays} {t('attWorkdays')}</em>
        {!isCalendarCycle(cycle) && <em className="pay-book-cycle"><i className="fa-regular fa-calendar" /> {cycleText(cycle)}</em>}
      </span>
      <span className="pay-book-lines">
        <BookLine label={t('payGross')} amount={fx.amount(run.total_gross)} />
        <BookLine label={t('payDeductionTotal')} amount={deductions ? `−${fx.amount(deductions)}` : '0'} tone="minus" />
        <BookLine label={t('paySsoEmployer')} amount={fx.amount(run.total_sso_employer)} />
        <BookLine label={t('payNet')} amount={`${fx.money(run.total_net)}`} tone="total" />
      </span>
      <span className="pay-book-foot">
        {paid
          ? <><i className="fa-solid fa-calendar-check" /> {moment(run.pay_date).format('DD/MM/YYYY')}{run.account && <> · {accountText(run.account)}</>}</>
          : Number(run.status) === SUBMITTED && !hrPays
            ? <><i className="fa-solid fa-building-columns" /> {t('paySubmittedHrHint')}</>
            : <><i className="fa-solid fa-hand-pointer" /> {t(hrPays ? 'payOpenToPayHr' : 'payOpenToPay')}</>}
      </span>
    </button>
  );
};

/** ໜ້າເປົ່າ: ເດືອນໜ້າ / ເດືອນນີ້ທີ່ຍັງບໍ່ສ້າງ / ເດືອນກ່ອນທີ່ລືມສ້າງ / ສະກຸນທີ່ຍັງບໍ່ມີໃບຂອງເດືອນ */
type PageKind = 'upcoming' | 'current' | 'missed' | 'currency';

/** ວິທີສະແດງ: ປຶ້ມ (ໜ້າລະເດືອນ) ຫຼື ພາບລວມປີ (ກຣາບ 12 ເດືອນ + ຕາຕະລາງ) — ຈື່ໄວ້ໃນເຄື່ອງນີ້ */
type View = 'book' | 'year' | 'history';
const VIEWS: ViewOption<View>[] = [
  { key: 'book', icon: 'fa-book-open', label: 'payViewBook' },
  { key: 'year', icon: 'fa-chart-column', label: 'payViewYear' },
];
/** ບໍລິສັດທີ່ບໍ່ມີໂມດູນບັນຊີ: ເພີ່ມ ປະຫວັດການຈ່າຍ (ບໍ່ມີລາຍຈ່າຍ / ບັນຊີໃຫ້ກວດຄືນ) */
const HR_VIEWS: ViewOption<View>[] = [...VIEWS, { key: 'history', icon: 'fa-clock-rotate-left', label: 'payViewHistory' }];

/** 57,629,255 → "57.6" (ລ້ານ) ສຳລັບປ້າຍເທິງແທ່ງກຣາບ */
const millions = (value: number) => {
  const m = value / 1_000_000;
  return m >= 100 ? Math.round(m).toString() : m.toFixed(1);
};

/** 1 ເດືອນຂອງພາບລວມປີ: ໃບທັງໝົດຂອງເດືອນ (ແຍກສະກຸນ), ໜ້າເປົ່າ ແລະ ສະກຸນທີ່ຍັງບໍ່ມີໃບ */
type MonthCell = { period: string; runs: Payroll[]; kind?: PageKind; missing: PayCurrency[] };

/** ສະຖານະທີ່ຍັງຄ້າງສຸດຂອງເດືອນ (ຮ່າງ > ລໍຖ້າບັນຊີ > ຈ່າຍແລ້ວ) — ສີແທ່ງກຣາບ */
const worstOf = (runs: Payroll[]) => runs.reduce((worst, r) => {
  const rank = (s: unknown) => (Number(s) === PAID ? 0 : Number(s) === SUBMITTED ? 1 : 2);
  return rank(r.status) > rank(worst.status) ? r : worst;
}, runs[0]);

/** ຈຳນວນເດືອນ (ບໍ່ນັບຊ້ຳ — ເດືອນໜຶ່ງມີຫຼາຍໃບ) */
const monthCount = (runs: Payroll[]) => new Set(runs.map((r) => r.period)).size;

/**
 * ພາບລວມປີ — ຕົວເລກລວມຂອງປີ, ກຣາບແທ່ງສຸດທິ 12 ເດືອນ (ຈ່າຍແລ້ວ = ຂຽວ, ຮ່າງ = ສົ້ມລາຍ, ຍັງບໍ່ສ້າງ = ເສັ້ນປະ)
 * ແລະ ຕາຕະລາງລາຍເດືອນ + ລວມ. ກົດເດືອນທີ່ມີ = ເປີດລາຍລະອຽດ; ເດືອນທີ່ສ້າງໄດ້ = ປຸ່ມສ້າງ
 */
const PayrollYearView = ({ year, months, creating, onOpen, onCreate, cycleOf }: {
  year: number;
  months: MonthCell[];
  creating: string | null;
  onOpen: (id: number) => void;
  onCreate: (period: string) => void;
  /** ຮອບຂອງເດືອນ (ວັນຕັດຮອບ) */
  cycleOf: (period: string) => { start: string; end: string };
}) => {
  const t = useT();
  const hrPays = useHrPays();
  const { monthName } = useDateNames();
  const runs = months.flatMap((m) => m.runs);
  const paid = runs.filter((r) => Number(r.status) === PAID);
  const drafts = runs.filter((r) => Number(r.status) !== PAID);
  const company = usePayCurrency();
  // ໃບຕ່າງສະກຸນ (ລາຍຄົນ / ປ່ຽນສະກຸນກາງປີ) ລວມແຍກຕາມສະກຸນ; ກຣາບທຽບເປັນກີບ (ລວມທຸກໃບຂອງເດືອນ)
  const total = (list: Payroll[], pick: (r: Payroll) => number, symbol = true) => totalByCurrency(list, pick, company, symbol);
  const monthNet = (cell: MonthCell) => cell.runs.reduce((sum, r) => sum + kipValueOf(r.total_net, r), 0);
  const peak = Math.max(1, ...months.map(monthNet));
  // ປກສ + ອາກອນ ນຳສົ່ງລັດເປັນກີບສະເໝີ (ໃບສະກຸນອື່ນ = *_lak ຕາມອັດຕາຂອງໃບ)
  const remitKip = (r: Payroll) => kipTotalOf(r, 'total_sso_employee') + kipTotalOf(r, 'total_sso_employer') + kipTotalOf(r, 'total_tax');
  const people = (cell: MonthCell) => cell.runs.reduce((sum, r) => sum + (Number(r.employees) || 0), 0);

  /** ປຸ່ມ/ສະຖານະຂອງເດືອນທີ່ບໍ່ມີເງິນເດືອນ */
  const emptyAction = (cell: MonthCell) => {
    if (cell.kind === 'upcoming') return <span className="pay-yr-muted"><i className="fa-solid fa-lock" /> {t('payOpensOn')} {moment(cycleOf(cell.period).start).format('DD/MM')}</span>;
    if (cell.kind) {
      return (
        <button type="button" className="acc-rp-btn is-primary" disabled={!canCreate || creating === cell.period} onClick={() => onCreate(cell.period)}>
          <i className={`fa-solid ${creating === cell.period ? 'fa-spinner fa-spin' : 'fa-plus'}`} /> {t('payCreate')}
        </button>
      );
    }
    return <span className="pay-yr-muted">—</span>;
  };

  return (
    <div className="pay-yr">
      <div className="pay-yr-kpis">
        <div className="is-main">
          <small>{t('payYrPaid')} · {monthCount(paid)} {t('payYrMonths')}</small>
          <b>{total(paid, (r) => r.total_net)}</b>
          <em>{t('payGross')} {total(paid, (r) => r.total_gross)}</em>
        </div>
        <div className={drafts.length ? 'is-warn' : ''}>
          <small>{t('payYrDraft')} · {monthCount(drafts)} {t('payYrMonths')}</small>
          <b>{total(drafts, (r) => r.total_net)}</b>
          <em>{drafts.length ? t('payYrDraftHint') : t('payYrNoDraft')}</em>
        </div>
        <div>
          <small>{t('payYrRemit')}</small>
          <b>{payMoney(paid.reduce((sum, r) => sum + remitKip(r), 0), KIP)}</b>
          <em>{t('payYrRemitHint')}</em>
        </div>
        <div>
          <small>{t('payYrPeople')}</small>
          <b>{Math.max(0, ...months.map(people))} {t('hrPeople')}</b>
          <em>{t('payYrPeopleHint')}</em>
        </div>
      </div>

      <section className="pay-yr-card">
        <header>
          <h4><i className="fa-solid fa-chart-column" /> {t('payYrChart')} {year}</h4>
          <span className="pay-yr-legend">
            <span className="is-paid" /> {t('payStatusPaid')}
            {!hrPays && <><span className="is-submitted" /> {t('payStatusSubmitted')}</>}
            <span className="is-draft" /> {t('payStatusDraft')}
            <small>{t('payYrUnit')}</small>
          </span>
        </header>
        <div className="pay-yr-bars">
          {months.map((cell) => {
            const first = cell.runs[0];
            const net = monthNet(cell);
            const state = first ? `is-${payrollState(worstOf(cell.runs).status).key}` : cell.kind ? `is-${cell.kind}` : 'is-none';
            const content = (
              <>
                <span className="pay-yr-track">
                  {first
                    ? <><em>{millions(net)}</em><i style={{ height: `${Math.max(4, (net / peak) * 100)}%` }} /></>
                    : cell.kind && cell.kind !== 'upcoming' ? <b><i className="fa-solid fa-plus" /></b>
                      : cell.kind === 'upcoming' ? <b><i className="fa-solid fa-lock" /></b> : null}
                </span>
                <small>{moment(`${cell.period}-01`).format('MM')}</small>
              </>
            );
            const title = first
              ? `${monthName(cell.period)} · ${cell.runs.map((r) => payMoney(r.total_net, r.currency)).join(' + ')}`
              : monthName(cell.period);
            if (first) {
              return <button key={cell.period} type="button" className={`pay-yr-bar ${state}`} title={title} onClick={() => onOpen(first._uuid)}>{content}</button>;
            }
            if (cell.kind && cell.kind !== 'upcoming') {
              return (
                <button key={cell.period} type="button" className={`pay-yr-bar ${state}`} title={`${t('payCreate')} · ${monthName(cell.period)}`}
                  disabled={!canCreate || creating === cell.period} onClick={() => onCreate(cell.period)}
                >
                  {content}
                </button>
              );
            }
            return <span key={cell.period} className={`pay-yr-bar ${state}`} title={title}>{content}</span>;
          })}
        </div>
      </section>

      <section className="pay-yr-card">
        <div className="pay-yr-scroll">
          <table className="pay-yr-table">
            <thead>
              <tr>
                <th>{t('payYrMonth')}</th>
                <th>{t('status')}</th>
                <th>{t('hrPeople')}</th>
                <th>{t('payGross')}</th>
                <th>{t('payDeductionTotal')}</th>
                <th>{t('paySsoEmployer')}</th>
                <th>{t('payNet')}</th>
                <th>{t(hrPays ? 'payDate' : 'payYrPaidOn')}</th>
              </tr>
            </thead>
            <tbody>
              {months.flatMap((cell) => {
                if (!cell.runs.length) {
                  return [(
                    <tr key={cell.period} className="is-empty">
                      <td><b>{monthName(cell.period)}</b></td>
                      <td colSpan={6}>{cell.kind ? <span className="pay-yr-muted">{t(PAGE_LABEL[cell.kind])}</span> : <span className="pay-yr-muted">{t('payYrNone')}</span>}</td>
                      <td>{emptyAction(cell)}</td>
                    </tr>
                  )];
                }
                // ເດືອນທີ່ມີຫຼາຍສະກຸນ: 1 ແຖວ ຕໍ່ ໃບ + ແຖວສ້າງໃບຂອງສະກຸນທີ່ຍັງບໍ່ມີ
                const several = cell.runs.length > 1 || cell.missing.length > 0;
                const missingRows = cell.missing.map((cur) => (
                  <tr key={`${cell.period}-${cur.code}`} className="is-empty">
                    <td><b>{monthName(cell.period)}</b> <CurrencyChip currency={cur} /></td>
                    <td colSpan={6}><span className="pay-yr-muted">{t('payAddCurrencyHint').replace('{n}', `${cur.code} · ${cur.name_la}`)}</span></td>
                    <td>
                      <button type="button" className="acc-rp-btn is-primary" disabled={!canCreate || creating === cell.period} onClick={() => onCreate(cell.period)}>
                        <i className={`fa-solid ${creating === cell.period ? 'fa-spinner fa-spin' : 'fa-plus'}`} /> {t('payCreateCurrency').replace('{n}', cur.code)}
                      </button>
                    </td>
                  </tr>
                ));
                return [...cell.runs.map((run) => {
                const state = payrollState(run.status, hrPays);
                const deductions = employeeDeductions(run);
                return (
                  <tr key={run._uuid} className="is-click" onClick={() => onOpen(run._uuid)}>
                    <td>
                      <b>{monthName(cell.period)}</b>{(several || !isKip(run.currency)) && <> <CurrencyChip currency={run.currency} /></>}
                      <small>{run.workdays} {t('attWorkdays')}{!isCalendarCycle(cycleOf(cell.period)) && <> · {cycleText(cycleOf(cell.period))}</>}</small>
                    </td>
                    <td>
                      <span className={`pay-yr-pill is-${state.key}`}>
                        <i className={`fa-solid ${state.icon}`} /> {t(state.label)}
                      </span>
                    </td>
                    <td>{run.employees}</td>
                    <td>{payAmount(run.total_gross, run.currency)}</td>
                    <td className="is-minus">{deductions ? `−${payAmount(deductions, run.currency)}` : '0'}</td>
                    <td>{payAmount(run.total_sso_employer, run.currency)}</td>
                    <td className="is-net">{payMoney(run.total_net, run.currency)}</td>
                    <td>
                      {state.key === 'paid'
                        ? <>{moment(run.pay_date).format('DD/MM/YYYY')}{run.account && <small>{accountText(run.account)}</small>}</>
                        : state.key === 'submitted' && !hrPays
                          ? <span className="pay-yr-muted"><i className="fa-solid fa-building-columns" /> {t('advWaitAccounting')}</span>
                          : <span className="pay-yr-muted"><i className="fa-solid fa-hand-pointer" /> {t(hrPays ? 'payOpenToPayHr' : 'payOpenToPay')}</span>}
                    </td>
                  </tr>
                );
                }), ...missingRows];
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>{t('total')} · {monthCount(runs)} {t('payYrMonths')}</td>
                <td>{total(runs, (r) => r.total_gross, false)}</td>
                <td className="is-minus">−{total(runs, (r) => employeeDeductions(r), false)}</td>
                <td>{total(runs, (r) => r.total_sso_employer, false)}</td>
                <td className="is-net">{total(runs, (r) => r.total_net)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
};

const PAGE_LABEL: Record<PageKind, string> = { upcoming: 'payUpcomingMonth', current: 'payNewMonth', missed: 'payMissedMonth', currency: 'payAddCurrency' };

/**
 * ໜ້າເປົ່າຂອງເດືອນທີ່ຍັງບໍ່ໄດ້ສ້າງ — ກົດສ້າງ = ຄິດເງິນເດືອນຂອງເດືອນນັ້ນ ແລ້ວເປີດລາຍລະອຽດ.
 * upcoming = ເດືອນໜ້າ: ສະແດງລໍຖ້າໄວ້ ແຕ່ສ້າງບໍ່ໄດ້ຈົນຮອດມື້ທຳອິດຂອງຮອບ (ຫຼັງວັນຕັດຮອບ);
 * currency = ເດືອນທີ່ມີໃບແລ້ວ ແຕ່ຍັງບໍ່ມີໃບຂອງສະກຸນນີ້ (ຄົນທີ່ຮັບສະກຸນນີ້ເຂົ້າວຽກໃໝ່) — ສ້າງ = ສ້າງສະເພາະສະກຸນທີ່ຍັງບໍ່ມີ
 */
const NewMonthPage = ({ period, cycle, kind, currency, busy, onCreate }: {
  period: string;
  cycle: { start: string; end: string };
  kind: PageKind;
  currency?: PayCurrency;
  busy: boolean;
  onCreate: () => void;
}) => {
  const t = useT();
  const { monthName } = useDateNames();
  const upcoming = kind === 'upcoming';
  const code = currency?.code ?? '';
  return (
    <article className={`pay-book is-new${upcoming ? ' is-upcoming' : ''}`}>
      <span className="pay-book-head">
        <small>{t(PAGE_LABEL[kind]).replace('{n}', code)}{currency && <CurrencyChip currency={currency} />}</small>
        <b>{monthName(period)}</b>
        <em>{isCalendarCycle(cycle) ? periodLabel(period) : cycleText(cycle)}</em>
      </span>
      <span className="pay-book-new">
        <span className="pay-book-plus"><i className={`fa-solid ${upcoming ? 'fa-hourglass-half' : 'fa-plus'}`} /></span>
        <small>
          {upcoming ? `${t('payOpensOn')} ${moment(cycle.start).format('DD/MM/YYYY')}`
            : currency ? t('payAddCurrencyHint').replace('{n}', `${code} · ${currency.name_la}`) : t('payNewMonthHint')}
        </small>
        <button type="button" className="acc-rp-btn is-primary" disabled={upcoming || !canCreate || busy} onClick={onCreate}>
          <i className={`fa-solid ${busy ? 'fa-spinner fa-spin' : upcoming ? 'fa-lock' : 'fa-money-check-dollar'}`} />{' '}
          {currency ? t('payCreateCurrency').replace('{n}', code) : t('payCreate')}
        </button>
      </span>
    </article>
  );
};

/** ລາຍການໃນປຶ້ມ: ໃບເງິນເດືອນ ຫຼື ໜ້າເປົ່າ */
type BookItem = { key: string; period: string; run?: Payroll; kind?: PageKind; currency?: PayCurrency };

/**
 * ປຶ້ມເງິນເດືອນ — ໜ້າລະເດືອນຂອງປີທີ່ເລືອກ (‹ ປີ ›) ລຽງຕາມເວລາ ເກົ່າ → ໃໝ່ ຄືໜ້າປຶ້ມ. ປີປັດຈຸບັນມີໜ້າເປົ່າຢູ່ບ່ອນຂອງມັນ:
 * ເດືອນກ່ອນທີ່ລືມສ້າງ (ບໍ່ໃຫ້ຂ້າມເດືອນ), ເດືອນນີ້ທີ່ຍັງບໍ່ໄດ້ສ້າງ ແລະ ເດືອນໜ້າຢູ່ທ້າຍສຸດ (ລໍຖ້າ — ສ້າງໄດ້ເມື່ອຮອດເດືອນ)
 */
const PayrollList = ({ onOpen }: { onOpen: (id: number) => void }) => {
  const t = useT();
  const thisYear = moment().year();
  const [year, setYear] = useState(thisYear);
  const [creating, setCreating] = useState<string | null>(null);
  const hrPays = useHrPays();
  const views = hrPays ? HR_VIEWS : VIEWS;
  const [savedView, setView] = useSavedView('payrollView', HR_VIEWS, 'book');
  const view = views.some((v) => v.key === savedView) ? savedView : 'book';
  const { rows, missing, currentPeriod, cutoffDay, loading } = usePayrolls(year);
  /** ຮອບຂອງເດືອນ (ວັນຕັດຮອບ) — ໃບທີ່ມີ = ວັນທີຂອງມັນ, ເດືອນທີ່ຍັງບໍ່ສ້າງ = ສູດ ຕໍ່ຈາກໃບເດືອນກ່ອນ */
  const cycleOf = (period: string) => cycleOfPeriod(period, cutoffDay, rows.find((r) => r.period === period),
    rows.find((r) => r.period === moment(`${period}-01`).subtract(1, 'month').format('YYYY-MM')));
  const current = currentPeriod ?? moment().format('YYYY-MM');
  const previous = moment(`${current}-01`).subtract(1, 'month').format('YYYY-MM');
  const next = moment(`${current}-01`).add(1, 'month').format('YYYY-MM');

  // ໜ້າເປົ່າ: ເດືອນນີ້ທີ່ຍັງບໍ່ມີ + ເດືອນກ່ອນທີ່ລືມສ້າງ (ສະເພາະເມື່ອມີເງິນເດືອນກ່ອນໜ້ານັ້ນແລ້ວ — ເລີ່ມໃຊ້ໃໝ່ບໍ່ຂຶ້ນ)
  const has = (period: string) => rows.some((r) => r.period === period);
  const inYear = missing.filter((m) => m.period.startsWith(String(year)));
  const pages: BookItem[] = loading ? [] : [
    ...(year === thisYear ? [{ key: `new-${next}`, period: next, kind: 'upcoming' as const }] : []),
    ...(current.startsWith(String(year)) && !has(current) ? [{ key: `new-${current}`, period: current, kind: 'current' as const }] : []),
    ...(previous.startsWith(String(year)) && !has(previous) && rows.some((r) => r.period < previous)
      ? [{ key: `new-${previous}`, period: previous, kind: 'missed' as const }] : []),
    // ເດືອນທີ່ມີໃບແລ້ວ ແຕ່ຍັງບໍ່ມີໃບຂອງສະກຸນໃດໜຶ່ງ
    ...inYear.map((m) => ({ key: `cur-${m.period}-${m.currency.code}`, period: m.period, kind: 'currency' as const, currency: m.currency })),
  ];
  /** ເດືອນທີ່ມີຫຼາຍສະກຸນ (ບອກສະກຸນໃນໜ້າປຶ້ມ) */
  const several = (period: string) => rows.filter((r) => r.period === period).length > 1 || inYear.some((m) => m.period === period);

  // ໜ້າທີ່ສ້າງແລ້ວ + ໜ້າເປົ່າ ລຽງຕາມເດືອນ ເກົ່າ → ໃໝ່ (ເດືອນດຽວກັນ: ໃບກີບກ່ອນ ຕາມລຳດັບຂອງ api, ແລ້ວໜ້າເປົ່າ)
  const timeline: BookItem[] = [
    ...rows.map((run) => ({ key: `run-${run._uuid}`, period: run.period, run })),
    ...pages,
  ].sort((a, b) => a.period.localeCompare(b.period));

  const create = async (period: string) => {
    try {
      setCreating(period);
      const res = await postApi('/payroll/create', { period });
      Notific.success('payCreated');
      onOpen(res.data.data._uuid);
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setCreating(null);
    }
  };

  return (
    <div className="acs-page">
      <div className="pay-year-bar">
        <div className="pay-year-nav">
          <button type="button" className="acc-rp-btn" aria-label={t('previous')} onClick={() => setYear(year - 1)}>
            <i className="fa-solid fa-chevron-left" />
          </button>
          <b>{year}</b>
          <button type="button" className="acc-rp-btn" aria-label={t('next')} disabled={year >= thisYear} onClick={() => setYear(year + 1)}>
            <i className="fa-solid fa-chevron-right" />
          </button>
        </div>
        <span className="pay-year-hint"><i className="fa-solid fa-circle-info" /> {t(view === 'history' ? 'payHistHint' : hrPays ? 'payYearHintHr' : 'payYearHint')}</span>
        <ViewSwitch views={views} value={view} onChange={setView} label="payViewLabel" className="pay-year-switch" />
      </div>

      <ListState loading={loading && !rows.length} empty={!rows.length && !pages.length} icon="fa-book">
        {view === 'history' ? (
          <PayrollHistory rows={rows} onOpen={onOpen} />
        ) : view === 'year' ? (
          <PayrollYearView year={year} creating={creating} onOpen={onOpen} onCreate={create} cycleOf={cycleOf}
            months={Array.from({ length: 12 }, (_, i) => {
              const period = `${year}-${String(i + 1).padStart(2, '0')}`;
              return {
                period,
                runs: rows.filter((r) => r.period === period),
                kind: pages.find((p) => p.period === period && p.kind !== 'currency')?.kind,
                missing: inYear.filter((m) => m.period === period).map((m) => m.currency),
              };
            })}
          />
        ) : (
        <div className="pay-books">
          {timeline.map((item) => (item.run
            ? <PayrollBook key={item.key} run={item.run} showCurrency={several(item.period) || !isKip(item.run.currency)} onOpen={() => onOpen(item.run!._uuid)} />
            : <NewMonthPage key={item.key} period={item.period} cycle={cycleOf(item.period)} kind={item.kind!} currency={item.currency}
              busy={creating === item.period} onCreate={() => create(item.period)} />
          ))}
        </div>
        )}
      </ListState>
    </div>
  );
};

export default PayrollList;
