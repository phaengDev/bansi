import { useEffect, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { formatNumber, getApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { useT } from '../../context/LanguageContext';
import { useDateNames } from '../../utils/dateNames';
import { money, type LoanCurrency } from '../account/loans/loanApi';
import { InstallmentStateChip } from '../account/loans/loanKit';
import { compact } from './creditCharts';

/** ງວດໜຶ່ງໃນປະຕິທິນ (GET /credit/calendar) — remaining = ຍັງບໍ່ໄດ້ຈ່າຍຂອງງວດນີ້ */
type DueItem = {
  date: string;
  loan_id: number;
  loan_code: string;
  no: number;
  customer: { name: string; phone: string | null };
  amount: number;
  remaining: number;
  state: 'paid' | 'partial' | 'overdue' | 'upcoming';
  currency: LoanCurrency | null;
};

/** ສີຂອງວັນ = ສະຖານະທີ່ໜັກສຸດຂອງວັນນັ້ນ: ກາຍກຳນົດ → ຍັງຕ້ອງເກັບ → ຈ່າຍຄົບແລ້ວ */
const dayTone = (items: DueItem[]) =>
  items.some((i) => i.state === 'overdue') ? 'is-overdue' : items.every((i) => i.state === 'paid') ? 'is-paid' : 'is-upcoming';
const TONE_ICON: Record<string, string> = { 'is-overdue': 'fa-triangle-exclamation', 'is-paid': 'fa-circle-check', 'is-upcoming': 'fa-clock' };

/**
 * ປະຕິທິນນັດຊຳລະ (ພາບລວມສິນເຊື່ອ) — ແຕ່ລະວັນໃນເດືອນທີ່ມີງວດຄົບກຳນົດ: ຈຳນວນສັນຍາ + ຍອດ, ສີຕາມສະຖານະ.
 * ກົດວັນ = ລາຍຊື່ງວດຂອງວັນນັ້ນ (ກົດແຖວ = ເປີດສັນຍາ). ກັ່ນຕາມສະກຸນເງິນທີ່ເລືອກຢູ່ໃນພາບລວມ; ເດືອນຂອງມັນເອງ ບໍ່ຂຶ້ນກັບຊ່ວງວັນທີ
 */
const DueCalendar = ({ currency, version, onOpen }: { currency: LoanCurrency | null; version: number; onOpen: (loanId: number) => void }) => {
  const t = useT();
  const { monthName, weekdayName, dayName } = useDateNames();
  const [month, setMonth] = useState(() => moment().format('YYYY-MM'));
  const [data, setData] = useState<{ items: DueItem[]; today: string; month: string } | null>(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getApi(`/credit/calendar?month=${month}`)
      .then((res) => {
        if (!alive) return;
        setData({ items: res.data?.data ?? [], today: res.data?.today ?? moment().format('YYYY-MM-DD'), month });
        setError('');
      })
      .catch((err) => alive && setError(getErrorMessage(err)));
    return () => {
      alive = false;
    };
  }, [month, version]);

  const shift = (months: number) => {
    setPicked(null);
    setMonth((current) => moment(`${current}-01`).add(months, 'month').format('YYYY-MM'));
  };

  const today = data?.today ?? moment().format('YYYY-MM-DD');
  const currencyKey = currency?.name ?? 'LAK';
  const items = (data?.month === month ? data.items : []).filter((i) => (i.currency?.name ?? 'LAK') === currencyKey);
  const byDay = new Map<string, DueItem[]>();
  items.forEach((i) => byDay.set(i.date, [...(byDay.get(i.date) ?? []), i]));

  const first = moment(`${month}-01`);
  const lead = (first.isoWeekday() + 6) % 7;
  const cells = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: first.daysInMonth() }, (_, i) => first.clone().add(i, 'day').format('YYYY-MM-DD')),
  ];
  // ຈັນ → ອາທິດ
  const weekdays = [1, 2, 3, 4, 5, 6, 0].map((day) => weekdayName(day));
  const monthLabel = monthName(month);

  // ວັນທີ່ເລືອກ: ກົດເອງ → ມື້ນີ້ (ຖ້າຢູ່ໃນເດືອນ) → ວັນທຳອິດທີ່ມີງວດ → ວັນທີ 1
  const inMonth = (date: string) => date.startsWith(month);
  const selected = (picked && inMonth(picked) && picked)
    || (inMonth(today) && today)
    || [...byDay.keys()].sort()[0]
    || `${month}-01`;
  const dayItems = byDay.get(selected) ?? [];

  const sum = (list: DueItem[], pick: (i: DueItem) => number) => list.reduce((n, i) => n + pick(i), 0);
  const contracts = new Set(items.map((i) => i.loan_id)).size;
  const scheduled = sum(items, (i) => i.amount);
  const remaining = sum(items, (i) => i.remaining);
  const overdue = sum(items.filter((i) => i.state === 'overdue'), (i) => i.remaining);

  return (
    <section className="cr-card cr-cal">
      <header>
        <span className="cr-cal-title"><b>{t('crCalTitle')}</b><small>{t('crCalHint')}</small></span>
        <span className="cr-legend">
          <span><i className="is-upcoming" /> {t('crCalLegendDue')}</span>
          <span><i className="is-overdue" /> {t('lnStateOverdue')}</span>
          <span><i className="is-paid" /> {t('crCalLegendPaid')}</span>
        </span>
      </header>

      <div className="cr-cal-bar">
        <div className="cr-cal-nav">
          <button type="button" onClick={() => shift(-1)} aria-label={t('lifePreviousMonth')}><i className="fa-solid fa-chevron-left" /></button>
          <strong>{monthLabel}</strong>
          <button type="button" onClick={() => shift(1)} aria-label={t('lifeNextMonth')}><i className="fa-solid fa-chevron-right" /></button>
          {!inMonth(moment().format('YYYY-MM-DD')) && (
            <button type="button" className="is-text" onClick={() => { setPicked(null); setMonth(moment().format('YYYY-MM')); }}>{t('crThisMonth')}</button>
          )}
        </div>
        <dl className="cr-cal-sum">
          <div>
            <dt>{t('crCalContracts')}</dt>
            <dd>{contracts} {t('crContracts')}{items.length !== contracts && <small className="is-muted">{t('crCalInstalmentsN').replace('{n}', String(items.length))}</small>}</dd>
          </div>
          <div><dt>{t('crCalScheduled')}</dt><dd>{money(scheduled, currency)}</dd></div>
          <div><dt>{t('crCalCollected')}</dt><dd className="is-good">{money(scheduled - remaining, currency)}</dd></div>
          <div><dt>{t('crCalRemaining')}</dt><dd className={overdue > 0 ? 'is-bad' : ''}>{money(remaining, currency)}{overdue > 0 && <small>{t('crCalOverdueOf').replace('{a}', formatNumber(overdue))}</small>}</dd></div>
        </dl>
      </div>

      {error ? (
        <div className="acc-class-empty cr-empty-sm"><i className="fa-solid fa-triangle-exclamation" /><p>{error}</p></div>
      ) : (
        <div className={`cr-cal-body${data?.month === month ? '' : ' is-loading'}`}>
          <div className="cr-cal-grid" role="grid" aria-label={monthLabel}>
            {weekdays.map((w) => <span key={w} className="cr-cal-weekday" role="columnheader">{w}</span>)}
            {cells.map((date, index) => {
              if (!date) return <span key={`lead-${index}`} className="cr-cal-blank" aria-hidden="true" />;
              const list = byDay.get(date) ?? [];
              const tone = list.length ? dayTone(list) : '';
              const count = new Set(list.map((i) => i.loan_id)).size;
              const label = list.length
                ? `${moment(date).format('DD/MM/YYYY')}: ${count} ${t('crContracts')}, ${money(sum(list, (i) => i.amount), currency)}`
                : moment(date).format('DD/MM/YYYY');
              return (
                <button
                  key={date}
                  type="button"
                  role="gridcell"
                  className={['cr-cal-day', tone, date === today && 'is-today', date === selected && 'is-selected', !list.length && 'is-empty'].filter(Boolean).join(' ')}
                  aria-selected={date === selected}
                  aria-label={label}
                  onClick={() => setPicked(date)}
                >
                  <em>{Number(date.slice(8))}</em>
                  {list.length > 0 && (
                    <>
                      <span className="cr-cal-count"><i className={`fa-solid ${TONE_ICON[tone]}`} aria-hidden="true" /><b>{count}</b> {t('crContracts')}</span>
                      <small>{compact(sum(list, (i) => i.amount))}</small>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <aside className="cr-cal-side" aria-live="polite">
            <header>
              <b>{dayName(selected)}</b>
              {dayItems.length > 0 && (
                <small>{new Set(dayItems.map((i) => i.loan_id)).size} {t('crContracts')} · {money(sum(dayItems, (i) => i.amount), currency)}</small>
              )}
            </header>
            {!data ? (
              <div className="text-center py-4"><Loader size="sm" /></div>
            ) : dayItems.length ? (
              <ul className="cr-cal-list">
                {dayItems.map((i) => (
                  <li key={`${i.loan_id}-${i.no}`}>
                    <button type="button" onClick={() => onOpen(i.loan_id)}>
                      <span className="cr-cal-who">
                        <b>{i.customer.name}</b>
                        <small>{[i.loan_code, `${t('lnInstallmentNo')} ${i.no}`, i.customer.phone].filter(Boolean).join(' · ')}</small>
                      </span>
                      <span className="cr-cal-amount">
                        <b>{money(i.amount, i.currency)}</b>
                        {i.state === 'partial' || (i.state === 'overdue' && i.remaining < i.amount)
                          ? <small>{t('crCalStillOwed').replace('{a}', money(i.remaining, i.currency))}</small>
                          : null}
                      </span>
                      <InstallmentStateChip state={i.state} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cr-cal-none"><i className="fa-regular fa-calendar" /> {items.length ? t('crCalNoneDay') : t('crCalNoneMonth')}</p>
            )}
          </aside>
        </div>
      )}
    </section>
  );
};

export default DueCalendar;
