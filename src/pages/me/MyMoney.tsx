import { useMemo, useState } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { useT } from '../../context/LanguageContext';
import type { MyOpen } from './meApi';
import {
  ACCOUNT_KIND_LABELS, AccountIcon, CURRENCY_LABEL, CURRENCY_ORDER, CategoryIcon, EntryRow, MoneyEmpty, moneyText, useMoneyData,
  type MoneyAccount, type MoneyCurrency, type MoneyEntriesData, type MoneySummary,
} from './moneyKit';
import { AddEntryButtons, useMoneyActions } from './moneyForms';

/** ສີຂອງບັນຊີໃນແຖບ "ເງິນຢູ່ໃສ" (ລຳດັບຄົງທີ່) — ເກີນ 4 ບັນຊີ ລວມເປັນ "ອື່ນໆ" ສີເທົາ */
const SHARE_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600'];
const OTHER_COLOR = '#b3c0cc';
const RECENT = 8;
const TOP = 5;
const HIDE_KEY = 'myMoneyHidden';

const day = (m: moment.Moment) => m.format('YYYY-MM-DD');

/** ຍອດ (ເຊື່ອງໄດ້ — ໜ້າຈໍຄອມຄົນອື່ນເຫັນໄດ້ງ່າຍ) */
const Amount = ({ value, currency, hidden }: { value: number; currency: MoneyCurrency; hidden: boolean }) =>
  <>{hidden ? '••••••' : moneyText(value, currency)}</>;

/** ລາຍຮັບ / ລາຍຈ່າຍ ຂອງ 1 ຊ່ວງ (ມື້ນີ້ / ເດືອນນີ້ / ປີນີ້) ໃນສະກຸນທີ່ເລືອກ */
const PeriodTile = ({ icon, label, caption, summary, currency, hidden }: {
  icon: string; label: string; caption: string; summary: MoneySummary | null; currency: MoneyCurrency; hidden: boolean;
}) => {
  const t = useT();
  return (
    <div className="my-money-period">
      <header><i className={`fa-solid ${icon}`} /> <b>{label}</b> <small>{caption}</small></header>
      {!summary ? <Loader size="xs" /> : (
        <>
          <span className="is-income"><i className="fa-solid fa-arrow-down" /> {t('mnyIncome')} <b>+<Amount value={summary.totals.income} currency={currency} hidden={hidden} /></b></span>
          <span className="is-expense"><i className="fa-solid fa-arrow-up" /> {t('mnyExpense')} <b>−<Amount value={summary.totals.expense} currency={currency} hidden={hidden} /></b></span>
        </>
      )}
    </div>
  );
};

/**
 * ລາຍຮັບ-ລາຍຈ່າຍຂອງຂ້ອຍ → ພາບລວມ (ຄືໜ້າ "ບັນຊີ" ໃນ app): ເງິນທັງໝົດແຍກສະກຸນ, ປຸ່ມລົງລາຍຈ່າຍ / ລາຍຮັບ / ໂອນ,
 * ມື້ນີ້ / ເດືອນນີ້ / ປີນີ້, ເງິນຢູ່ໃສ (ແຕ່ລະບັນຊີ ກົດ = ລາຍການຂອງບັນຊີນັ້ນ), ລາຍຈ່າຍຫຼາຍສຸດເດືອນນີ້ ແລະ ລາຍການລ່າສຸດ
 */
const MyMoney = ({ onOpen }: { onOpen: MyOpen }) => {
  const t = useT();
  const now = useMemo(() => moment(), []);
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_KEY) === '1');
  const [picked, setPicked] = useState<MoneyCurrency | null>(null);
  const { data: accountData } = useMoneyData<{ data: MoneyAccount[] }>('/money/me/accounts');
  const accounts = useMemo(() => accountData?.data ?? [], [accountData]);
  const money = useMoneyActions(accountData?.data);
  const { data: recent } = useMoneyData<MoneyEntriesData>('/money/me/entries', { from: day(now.clone().subtract(364, 'days')), to: day(now) });

  // ສະກຸນທີ່ມີບັນຊີ (ບໍ່ມີບັນຊີ = ກີບ); ເລືອກເອງແລ້ວ = ຕາມນັ້ນ
  const currencies = CURRENCY_ORDER.filter((c) => accounts.some((a) => a.currency === c));
  const currency = picked ?? currencies[0] ?? 'LAK';
  const range = (unit: 'day' | 'month' | 'year') => ({ from: day(now.clone().startOf(unit)), to: day(now.clone().endOf(unit)), currency });
  const { data: today } = useMoneyData<MoneySummary>('/money/me/summary', range('day'));
  const { data: month } = useMoneyData<MoneySummary>('/money/me/summary', range('month'));
  const { data: year } = useMoneyData<MoneySummary>('/money/me/summary', range('year'));

  const toggleHidden = () => {
    localStorage.setItem(HIDE_KEY, hidden ? '0' : '1');
    setHidden(!hidden);
  };

  if (!accountData || !recent) return <div className="text-center py-5"><Loader size="md" content={t('loadingDots')} vertical /></div>;
  // ຍັງບໍ່ມີຫຍັງ — ເລີ່ມດ້ວຍການເພີ່ມບັນຊີທຳອິດ
  if (!accounts.length && !recent.data.length) {
    return (
      <div className="acc-rp att-page my-page my-money">
        <MoneyEmpty text={t('mnyNoData')} action={<button type="button" className="acc-rp-btn is-primary" onClick={money.addAccount}><i className="fa-solid fa-plus" /> {t('mnyNewAccount')}</button>} />
        {money.forms}
      </div>
    );
  }

  const balanceOf = (c: MoneyCurrency) => accounts.filter((a) => a.currency === c).reduce((s, a) => s + a.balance, 0);
  const mine = accounts.filter((a) => a.currency === currency).sort((a, b) => b.balance - a.balance);
  const total = mine.reduce((s, a) => s + a.balance, 0);
  // ແຖບສ່ວນແບ່ງ: ສະເພາະຍອດບວກ (ບັນຊີຕິດລົບ ບໍ່ມີສ່ວນແບ່ງ)
  const positive = mine.filter((a) => a.balance > 0);
  const shareTotal = positive.reduce((s, a) => s + a.balance, 0);
  const shown = positive.slice(0, SHARE_COLORS.length);
  const rest = positive.slice(SHARE_COLORS.length).reduce((s, a) => s + a.balance, 0);
  const parts = [
    ...shown.map((a, i) => ({ key: String(a._uuid), label: a.name, value: a.balance, color: SHARE_COLORS[i] })),
    ...(rest > 0 ? [{ key: 'rest', label: t('mnyOthers'), value: rest, color: OTHER_COLOR }] : []),
  ];
  const colorOf = (a: MoneyAccount) => {
    const i = shown.indexOf(a);
    return i >= 0 ? SHARE_COLORS[i] : a.balance > 0 ? OTHER_COLOR : 'transparent';
  };
  const pct = (value: number) => (shareTotal > 0 ? Math.round((value / shareTotal) * 100) : 0);

  // ລາຍຈ່າຍເດືອນນີ້ຕາມໝວດໃຫຍ່ (ປະເພດຍ່ອຍລວມເຂົ້າໝວດໃຫຍ່ຂອງມັນ)
  const groups = new Map<number, { name: string; icon: string; color: string; total: number }>();
  for (const row of month?.categories ?? []) {
    if (row.kind !== 'expense') continue;
    const g = groups.get(row.group_id) ?? { name: row.group ?? row.name, icon: row.icon, color: row.color, total: 0 };
    g.total += row.total;
    groups.set(row.group_id, g);
  }
  const top = [...groups.values()].sort((a, b) => b.total - a.total);
  const spent = month?.totals.expense ?? 0;

  return (
    <div className="acc-rp att-page my-page my-money">
      <section className="my-money-hero">
        <header>
          <span><i className="fa-solid fa-wallet" /> {t('mnyAllMoney')} · {accounts.length} {t('mnyAccountsUnit')}</span>
          <button type="button" className="my-money-eye" onClick={toggleHidden} title={t(hidden ? 'mnyShow' : 'mnyHide')} aria-label={t(hidden ? 'mnyShow' : 'mnyHide')}>
            <i className={`fa-solid ${hidden ? 'fa-eye' : 'fa-eye-slash'}`} />
          </button>
        </header>
        <div className="my-money-hero-sums">
          {(currencies.length ? currencies : (['LAK'] as MoneyCurrency[])).map((c, i) => (
            <b key={c} className={i === 0 ? 'is-main' : ''}><Amount value={balanceOf(c)} currency={c} hidden={hidden} /></b>
          ))}
        </div>
        <small>{t('mnyOnlyYou')}</small>
      </section>

      <div className="my-money-toolbar">
        {currencies.length > 1 && (
          <div className="acc-type-segment my-money-cur" role="tablist">
            {currencies.map((c) => (
              <button key={c} type="button" role="tab" aria-selected={c === currency} className={c === currency ? 'is-active' : ''} onClick={() => setPicked(c)}>
                {t(CURRENCY_LABEL[c])}
              </button>
            ))}
          </div>
        )}
        <AddEntryButtons onAdd={money.addEntry} />
      </div>

      <div className="my-money-periods">
        <PeriodTile icon="fa-sun" label={t('myToday')} caption={now.format('DD/MM')} summary={today} currency={currency} hidden={hidden} />
        <PeriodTile icon="fa-calendar-days" label={t('attThisMonth')} caption={now.format('MM/YYYY')} summary={month} currency={currency} hidden={hidden} />
        <PeriodTile icon="fa-calendar" label={t('mnyThisYear')} caption={now.format('YYYY')} summary={year} currency={currency} hidden={hidden} />
      </div>

      <div className="my-grid">
        <section className="my-card my-money-where">
          <header>
            <h3><i className="fa-solid fa-building-columns" /> {t('mnyWhere')}</h3>
            <button type="button" className="acc-rp-btn" onClick={() => onOpen('moneyAccounts')}>{t('mnyManageAccounts')} <i className="fa-solid fa-chevron-right" /></button>
          </header>
          <div className="my-money-where-sum">
            <span>{t(CURRENCY_LABEL[currency])} · {mine.length} {t('mnyAccountsUnit')}</span>
            <b><Amount value={total} currency={currency} hidden={hidden} /></b>
          </div>
          {parts.length > 1 && (
            <div className="my-money-share" role="img" aria-label={parts.map((p) => `${p.label} ${pct(p.value)}%`).join(', ')}>
              {parts.map((p) => (
                <span key={p.key} style={{ flexGrow: p.value, background: p.color }} title={`${p.label} · ${hidden ? '••••••' : moneyText(p.value, currency)} · ${pct(p.value)}%`}>
                  {pct(p.value) >= 8 && <em>{pct(p.value)}%</em>}
                </span>
              ))}
            </div>
          )}
          {!mine.length ? (
            <p className="my-money-none">
              {t('mnyNoAccountsCur')}{' '}
              <button type="button" className="acc-rp-btn" onClick={money.addAccount}><i className="fa-solid fa-plus" /> {t('mnyNewAccount')}</button>
            </p>
          ) : (
            <div className="my-money-accounts">
              {mine.map((a) => (
                <button key={a._uuid} type="button" className="my-money-account" onClick={() => onOpen('moneyEntries', { action: 'open', id: a._uuid })}>
                  <i className="my-money-swatch" style={{ background: colorOf(a) }} aria-hidden="true" />
                  <AccountIcon kind={a.kind} logo={a.bank?.logo} />
                  <span className="my-money-account-text">
                    <b>{a.name}</b>
                    <small>{a.bank?.abbr ?? t(ACCOUNT_KIND_LABELS[a.kind])}{a.account_no ? ` · ${a.account_no}` : ''}</small>
                  </span>
                  <b className={a.balance < 0 ? 'is-expense' : ''}><Amount value={a.balance} currency={a.currency} hidden={hidden} /></b>
                  <i className="fa-solid fa-chevron-right" />
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="my-card my-money-top">
          <header>
            <h3><i className="fa-solid fa-chart-simple" /> {t('mnyTopSpend')}</h3>
            <button type="button" className="acc-rp-btn" onClick={() => onOpen('moneyReport')}>{t('myMoneyReport')} <i className="fa-solid fa-chevron-right" /></button>
          </header>
          {!month ? <Loader size="sm" /> : !top.length ? <p className="my-money-none">{t('mnyNoExpense')}</p> : (
            <ul className="my-money-bars">
              {top.slice(0, TOP).map((g) => {
                const share = spent > 0 ? (g.total / spent) * 100 : 0;
                return (
                  <li key={g.name} title={`${g.name} · ${moneyText(g.total, currency)} · ${Math.round(share)}%`}>
                    <CategoryIcon icon={g.icon} color={g.color} />
                    <span className="my-money-bar-text">
                      <span><b>{g.name}</b><b><Amount value={g.total} currency={currency} hidden={hidden} /></b></span>
                      <span className="my-money-bar is-expense"><i style={{ width: `${Math.max(share, 2)}%` }} /></span>
                    </span>
                    <small>{Math.round(share)}%</small>
                  </li>
                );
              })}
              {top.length > TOP && <li className="my-money-more">{t('mnyMoreGroups').replace('{n}', String(top.length - TOP))}</li>}
            </ul>
          )}
        </section>
      </div>

      <section className="my-card my-money-recent">
        <header>
          <h3><i className="fa-solid fa-clock-rotate-left" /> {t('mnyRecent')}</h3>
          <button type="button" className="acc-rp-btn" onClick={() => onOpen('moneyEntries')}>{t('mnySeeAll')} <i className="fa-solid fa-chevron-right" /></button>
        </header>
        {!recent.data.length ? <p className="my-money-none">{t('mnyNoEntriesYear')}</p> : (
          <div className="my-money-list">
            {recent.data.slice(0, RECENT).map((e) => <EntryRow key={e._uuid} entry={e} onOpen={money.openEntry} showDate />)}
          </div>
        )}
      </section>

      {money.forms}
    </div>
  );
};

export default MyMoney;
