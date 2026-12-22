import { useEffect, useMemo, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import { toPeriod } from '../hr/attendance/attendanceApi';
import { MonthStepper } from '../hr/attendance/attendanceKit';
import { YearStepper } from '../account/setting/settingKit';
import type { MyIntent } from './meApi';
import {
  AccountIcon, CURRENCY_LABEL, CategoryIcon, MoneyEmpty, moneyText, useMoneyData,
  type MoneyCurrency, type MoneyKind, type MoneySummary,
} from './moneyKit';

type Group = { id: number; name: string; icon: string; color: string; total: number; count: number; items: MoneySummary['categories'] };

/** ແຖວຂອງໝວດ → ກຸ່ມຕາມໝວດໃຫຍ່ (ປະເພດຍ່ອຍຢູ່ໃນ items), ຫຼາຍສຸດກ່ອນ */
const groupsOf = (rows: MoneySummary['categories'], kind: MoneyKind) => {
  const groups = new Map<number, Group>();
  for (const row of rows) {
    if (row.kind !== kind) continue;
    const g = groups.get(row.group_id) ?? { id: row.group_id, name: row.group ?? row.name, icon: row.icon, color: row.color, total: 0, count: 0, items: [] };
    g.total += row.total;
    g.count += row.count;
    if (row.group) g.items.push(row);
    groups.set(row.group_id, g);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total);
};

/**
 * ລາຍຮັບ-ລາຍຈ່າຍຂອງຂ້ອຍ → ລາຍງານ (ຄື "ລາຍງານບັນຊີ" ໃນ app): ເດືອນ ຫຼື ປີ, 1 ສະກຸນ (ບໍ່ແປງຄ່າ) — ຍອດລວມ,
 * ແຍກຕາມໝວດ (ລາຍຈ່າຍ / ລາຍຮັບ) ຫຼື ຕາມບັນຊີ. intent { action: 'tab', tab: 'account' } = ເປີດແຖບຕາມບັນຊີ
 */
const MyMoneyReport = ({ intent, onIntentDone }: { intent: MyIntent | null; onIntentDone: () => void }) => {
  const t = useT();
  const [mode, setMode] = useState<'month' | 'year'>('month');
  const [period, setPeriod] = useState(toPeriod(new Date()));
  const [year, setYear] = useState(moment().year());
  const [currency, setCurrency] = useState<MoneyCurrency>('LAK');
  const [by, setBy] = useState<'category' | 'account'>('category');
  const [kind, setKind] = useState<MoneyKind>('expense');

  useEffect(() => {
    if (intent?.action !== 'tab') return;
    setBy(intent.tab === 'account' ? 'account' : 'category');
    onIntentDone();
  }, [intent, onIntentDone]);

  const params = useMemo(() => {
    const start = mode === 'month' ? moment(`${period}-01`) : moment(`${year}-01-01`);
    return { from: start.format('YYYY-MM-DD'), to: start.clone().endOf(mode).format('YYYY-MM-DD'), currency };
  }, [mode, period, year, currency]);
  const { data, loading } = useMoneyData<MoneySummary>('/money/me/summary', params);

  const groups = useMemo(() => (data ? groupsOf(data.categories, kind) : []), [data, kind]);
  const kindTotal = data ? (kind === 'expense' ? data.totals.expense : data.totals.income) : 0;
  const currencies = data?.currencies.length ? data.currencies : [currency];
  const share = (value: number) => (kindTotal > 0 ? (value / kindTotal) * 100 : 0);
  const accounts = data?.accounts ?? [];

  return (
    <div className="acc-rp att-page my-page my-money">
      <div className="acc-rp-filters">
        <div className="acc-rp-filter-row">
          <div className="acc-type-segment" role="tablist">
            <button type="button" role="tab" aria-selected={mode === 'month'} className={mode === 'month' ? 'is-active' : ''} onClick={() => setMode('month')}>{t('mnyMonth')}</button>
            <button type="button" role="tab" aria-selected={mode === 'year'} className={mode === 'year' ? 'is-active' : ''} onClick={() => setMode('year')}>{t('mnyYear')}</button>
          </div>
          {mode === 'month'
            ? <MonthStepper period={period} onChange={setPeriod} />
            : <div className="att-nav"><YearStepper year={year} onChange={setYear} max={moment().year()} /></div>}
          {currencies.length > 1 && (
            <div className="acc-type-segment" role="tablist">
              {currencies.map((c) => (
                <button key={c} type="button" role="tab" aria-selected={c === currency} className={c === currency ? 'is-active' : ''} onClick={() => setCurrency(c)}>{t(CURRENCY_LABEL[c])}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      {!data ? (
        <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>
      ) : (
        <div className={`my-money-report${loading ? ' is-refreshing' : ''}`}>
          <div className="my-money-stats">
            <div><small><i className="fa-solid fa-arrow-down" /> {t('mnyIncome')}</small><b className="is-income">+{moneyText(data.totals.income, currency)}</b></div>
            <div><small><i className="fa-solid fa-arrow-up" /> {t('mnyExpense')}</small><b className="is-expense">−{moneyText(data.totals.expense, currency)}</b></div>
            <div>
              <small><i className="fa-solid fa-scale-balanced" /> {t('mnyNetHint')}</small>
              <b className={data.totals.balance < 0 ? 'is-expense' : ''}>{data.totals.balance < 0 ? '−' : ''}{moneyText(Math.abs(data.totals.balance), currency)}</b>
            </div>
            <div><small><i className="fa-solid fa-list" /> {t('mnyCount')}</small><b>{data.totals.count}</b></div>
          </div>

          <section className="my-card">
            <header>
              <div className="acc-type-segment" role="tablist">
                <button type="button" role="tab" aria-selected={by === 'category'} className={by === 'category' ? 'is-active' : ''} onClick={() => setBy('category')}><i className="fa-solid fa-chart-pie" /> {t('mnyByCategory')}</button>
                <button type="button" role="tab" aria-selected={by === 'account'} className={by === 'account' ? 'is-active' : ''} onClick={() => setBy('account')}><i className="fa-solid fa-building-columns" /> {t('mnyByAccount')}</button>
              </div>
              {by === 'category' && (
                <div className="acc-type-segment" role="tablist">
                  <button type="button" role="tab" aria-selected={kind === 'expense'} className={kind === 'expense' ? 'is-active' : ''} onClick={() => setKind('expense')}>{t('mnyExpense')}</button>
                  <button type="button" role="tab" aria-selected={kind === 'income'} className={kind === 'income' ? 'is-active' : ''} onClick={() => setKind('income')}>{t('mnyIncome')}</button>
                </div>
              )}
            </header>

            {by === 'category' ? (
              !groups.length ? <MoneyEmpty text={t(kind === 'expense' ? 'mnyNoExpense' : 'mnyNoIncome')} /> : (
                <ul className="my-money-bars is-report">
                  {groups.map((g) => (
                    <li key={g.id} className="my-money-group">
                      <div className="my-money-group-row" title={`${g.name} · ${moneyText(g.total, currency)} · ${Math.round(share(g.total))}%`}>
                        <CategoryIcon icon={g.icon} color={g.color} />
                        <span className="my-money-bar-text">
                          <span><b>{g.name}</b><b>{moneyText(g.total, currency)}</b></span>
                          <span className={`my-money-bar is-${kind}`}><i style={{ width: `${Math.max(share(g.total), 1.5)}%` }} /></span>
                        </span>
                        <small>{Math.round(share(g.total))}%<em>{g.count} {t('mnyEntriesUnit')}</em></small>
                      </div>
                      {g.items.length > 0 && (
                        <ul className="my-money-subs">
                          {g.items.map((item) => (
                            <li key={item.category_id}>
                              <span>{item.name}</span>
                              <small>{item.count} {t('mnyEntriesUnit')}</small>
                              <b>{moneyText(item.total, currency)}</b>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )
            ) : !accounts.length ? <MoneyEmpty text={t('mnyNoData')} /> : (
              <div className="acc-rp-scroll">
                <table className="acc-gl-table hr-table my-money-table">
                  <thead>
                    <tr>
                      <th>{t('mnyAccount')}</th>
                      <th className="text-end">{t('mnyIncome')}</th>
                      <th className="text-end">{t('mnyExpense')}</th>
                      <th className="text-end">{t('mnyTransferIn')}</th>
                      <th className="text-end">{t('mnyTransferOut')}</th>
                      <th className="text-end">{t('mnyBalanceNow')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.map((a) => (
                      <tr key={`${a.account_id ?? 'none'}-${a.currency}`} className={a.active ? '' : 'is-muted'}>
                        <td>
                          <span className="my-money-table-name">
                            <AccountIcon kind={a.kind} logo={a.logo} />
                            <span><b>{a.account_id ? a.name : t('mnyNoAccount')}</b><small>{a.currency}{a.account_id && !a.active ? ` · ${t('mnyDeleted')}` : ''}</small></span>
                          </span>
                        </td>
                        <td className="text-end is-income">{a.income ? `+${moneyText(a.income, a.currency)}` : '—'}</td>
                        <td className="text-end is-expense">{a.expense ? `−${moneyText(a.expense, a.currency)}` : '—'}</td>
                        <td className="text-end">{a.transfer_in ? moneyText(a.transfer_in, a.currency) : '—'}</td>
                        <td className="text-end">{a.transfer_out ? moneyText(a.transfer_out, a.currency) : '—'}</td>
                        <td className="text-end"><b>{a.balance === null ? '—' : moneyText(a.balance, a.currency)}</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {by === 'account' && <p className="my-money-footnote">{t('mnyAccountsNote')}</p>}
        </div>
      )}
    </div>
  );
};

export default MyMoneyReport;
