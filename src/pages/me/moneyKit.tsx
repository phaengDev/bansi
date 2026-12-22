import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Loader } from 'rsuite';
import moment from 'moment';
import { getApi } from '../../utils/configApi';
import { useT } from '../../context/LanguageContext';
import { payMoney } from '../hr/payroll/payrollApi';
import { useGetData, weekdayKey } from '../hr/attendance/attendanceApi';
import { SettingModal } from '../account/setting/settingKit';
import { idOf } from './meApi';

/**
 * ລາຍຮັບ-ລາຍຈ່າຍຂອງຂ້ອຍ — ບັນຊີເງິນສ່ວນຕົວຂອງພະນັກງານ (api /money/me/…, ເຫັນສະເພາະຂອງຕົນເອງ, ບໍ່ກ່ຽວກັບບັນຊີບໍລິສັດ).
 * ບັນທຶກໄດ້ທັງໃນຄອມ (ຂອງຂ້ອຍ — ບັນຊີທີ່ຜູກກັບພະນັກງານ) ແລະ ໃນ app ພະນັກງານ: ຂໍ້ມູນຊຸດດຽວກັນ ເຫັນທັງສອງບ່ອນ.
 * ໝວດ (ເພີ່ມ / ແກ້ໄຂ) ຍັງເຮັດໃນ app
 */

export type MoneyCurrency = 'LAK' | 'THB' | 'USD';
export type MoneyKind = 'income' | 'expense';
export type MoneyEntryKind = MoneyKind | 'transfer';
export type MoneyAccountKind = 'cash' | 'bank' | 'wallet';

/** GET /money/me/accounts — ບັນຊີທີ່ໃຊ້ງານ ພ້ອມຍອດປັດຈຸບັນ */
export type MoneyAccount = {
  _uuid: number;
  name: string;
  kind: MoneyAccountKind;
  bank: { _uuid: number; abbr: string; name: string; logo: string | null } | null;
  account_no: string | null;
  currency: MoneyCurrency;
  opening_balance: number;
  balance: number;
  active: boolean;
};

type AccountBrief = { _uuid: number; name: string; kind: MoneyAccountKind; logo: string | null; currency: MoneyCurrency; active: boolean };

export type MoneyEntry = {
  _uuid: number;
  kind: MoneyEntryKind;
  category_id: number | null;
  /** ໝວດໃຫຍ່ (ລາຍການຂອງປະເພດ = ໝວດໃຫຍ່ຂອງປະເພດນັ້ນ) */
  group_id: number | null;
  category: { name: string; icon: string; color: string; group: string | null } | null;
  account_id: number | null;
  account: AccountBrief | null;
  to_account_id: number | null;
  to_account: AccountBrief | null;
  amount: number;
  to_amount: number | null;
  currency: MoneyCurrency;
  entry_date: string;
  note: string | null;
  has_photo: boolean;
  source: string | null;
  createdAt: string;
};

/** GET /money/me/categories — ໝວດໃຫຍ່ (parent_id null) ແລະ ປະເພດຍ່ອຍ (ໄອຄອນ / ສີ ຂອງໝວດໃຫຍ່) */
export type MoneyCategory = {
  _uuid: number;
  kind: MoneyKind;
  name: string;
  icon: string;
  color: string;
  parent_id: number | null;
  group: string | null;
  active: boolean;
};

/** GET /money/me/banks — ທະນາຄານທີ່ເປີດໃຊ້ (ໂລໂກ້) */
export type MoneyBank = { _uuid: number; abbr: string; name: string; logo: string | null };

export type MoneyTotals = { currency: MoneyCurrency; income: number; expense: number };

/** GET /money/me/entries?from=&to=&account_id=&kind=&offset= */
export type MoneyEntriesData = { from: string; to: string; today: string; data: MoneyEntry[]; has_more: boolean; totals: MoneyTotals[] };

/** GET /money/me/summary?from=&to=&currency= */
export type MoneySummary = {
  from: string;
  to: string;
  currency: MoneyCurrency;
  currencies: MoneyCurrency[];
  totals: { income: number; expense: number; balance: number; count: number };
  categories: { category_id: number; group_id: number; group: string | null; kind: MoneyKind; name: string; icon: string; color: string; total: number; count: number }[];
  accounts: {
    account_id: number | null; name: string; kind: MoneyAccountKind | null; logo: string | null; currency: MoneyCurrency; active: boolean;
    balance: number | null; income: number; expense: number; transfer_in: number; transfer_out: number; count: number;
  }[];
};

export const CURRENCY: Record<MoneyCurrency, { symbol: string; decimals: number }> = {
  LAK: { symbol: '₭', decimals: 0 },
  THB: { symbol: '฿', decimals: 2 },
  USD: { symbol: '$', decimals: 2 },
};

export const CURRENCY_ORDER: MoneyCurrency[] = ['LAK', 'THB', 'USD'];
export const CURRENCY_LABEL: Record<MoneyCurrency, string> = { LAK: 'mnyCurLAK', THB: 'mnyCurTHB', USD: 'mnyCurUSD' };

/** "₭ 1,250,000" / "$ 12.50" — ລາຍການ / ບັນຊີ ໃຊ້ສະກຸນຂອງບັນຊີ ບໍ່ແປງຄ່າ */
export const moneyText = (amount: number, currency: MoneyCurrency) => payMoney(amount, CURRENCY[currency] ?? CURRENCY.LAK);

// ---- ໂຫຼດຄືນທຸກໜ້າ ເມື່ອບັນທຶກ / ແກ້ໄຂ / ລຶບ (ພາບລວມ, ລາຍການ, ລາຍງານ, ບັນຊີ ເປີດພ້ອມກັນໄດ້)
let moneyVersion = 0;
const moneyListeners = new Set<() => void>();
const subscribeMoney = (listener: () => void) => {
  moneyListeners.add(listener);
  return () => {
    moneyListeners.delete(listener);
  };
};
/** ຂໍ້ມູນເງິນປ່ຽນແລ້ວ — ທຸກ useMoneyData ໂຫຼດຄືນ */
export const moneyChanged = () => {
  moneyVersion += 1;
  moneyListeners.forEach((listener) => listener());
};

/** useGetData ຂອງ /money/me/… ທີ່ໂຫຼດຄືນເອງເມື່ອ moneyChanged() */
export const useMoneyData = <T,>(path: string, params: Record<string, unknown> | null = {}) => {
  const result = useGetData<T>(path, params);
  const version = useSyncExternalStore(subscribeMoney, () => moneyVersion);
  const seen = useRef(version);
  const reload = useRef(result.reload);
  reload.current = result.reload;
  useEffect(() => {
    if (version === seen.current) return;
    seen.current = version;
    reload.current();
  }, [version]);
  return result;
};

/** ໄອຄອນຂອງໝວດ — ຊື່ດຽວກັບ moneyIcons ຂອງ app (ບໍ່ຮູ້ຈັກ = ອື່ນໆ) */
const CATEGORY_ICONS: Record<string, string> = {
  salary: 'fa-money-bill-wave', bonus: 'fa-gift', savings: 'fa-piggy-bank', food: 'fa-utensils', coffee: 'fa-mug-hot',
  transport: 'fa-motorcycle', fuel: 'fa-gas-pump', phone: 'fa-mobile-screen', shopping: 'fa-bag-shopping', home: 'fa-house',
  bills: 'fa-receipt', health: 'fa-kit-medical', family: 'fa-people-roof', education: 'fa-graduation-cap', gift: 'fa-gifts',
  fun: 'fa-gamepad', travel: 'fa-plane', beauty: 'fa-spa', pet: 'fa-paw', invest: 'fa-arrow-trend-up', loan: 'fa-building-columns',
  work: 'fa-briefcase', other: 'fa-ellipsis',
};
const ACCOUNT_ICONS: Record<MoneyAccountKind, string> = { cash: 'fa-money-bill-wave', bank: 'fa-building-columns', wallet: 'fa-mobile-screen' };
export const ACCOUNT_KIND_LABELS: Record<MoneyAccountKind, string> = { cash: 'mnyKindCash', bank: 'mnyKindBank', wallet: 'mnyKindWallet' };

const COLOR = /^#[0-9A-Fa-f]{6}$/;

/** ໄອຄອນໝວດໃນວົງ (ສີຂອງໝວດທີ່ຕັ້ງໃນ app) — ການໂອນ = ລູກສອນ */
export const CategoryIcon = ({ icon, color, transfer }: { icon?: string | null; color?: string | null; transfer?: boolean }) => {
  const tint = !transfer && color && COLOR.test(color) ? color : null;
  return (
    <span className={`my-money-icon${transfer ? ' is-transfer' : ''}`} style={tint ? { color: tint, background: `${tint}1f` } : undefined}>
      <i className={`fa-solid ${transfer ? 'fa-right-left' : CATEGORY_ICONS[icon ?? ''] ?? CATEGORY_ICONS.other}`} aria-hidden="true" />
    </span>
  );
};

/** ໂລໂກ້ທະນາຄານ ຫຼື ໄອຄອນຕາມປະເພດບັນຊີ */
export const AccountIcon = ({ kind, logo }: { kind: MoneyAccountKind | null; logo?: string | null }) => (
  <span className={`my-money-account-icon is-${kind ?? 'none'}`}>
    {logo ? <img src={logo} alt="" /> : <i className={`fa-solid ${kind ? ACCOUNT_ICONS[kind] : 'fa-circle-question'}`} aria-hidden="true" />}
  </span>
);

/** ຊື່ຂອງລາຍການ: ໝວດ (ໝວດໃຫຍ່ · ປະເພດ) ຫຼື ໂອນ ບັນຊີ → ບັນຊີ */
export const entryTitle = (e: MoneyEntry, t: (key: string) => string) => {
  if (e.kind === 'transfer') return `${e.account?.name ?? t('mnyNoAccount')} → ${e.to_account?.name ?? t('mnyNoAccount')}`;
  if (!e.category) return t('mnyNoCategory');
  return e.category.group ? `${e.category.group} · ${e.category.name}` : e.category.name;
};

/** ຈຳນວນຂອງລາຍການ (+ ຮັບ / − ຈ່າຍ / ໂອນ ບໍ່ມີເຄື່ອງໝາຍ) — ໂອນຂ້າມສະກຸນ = ອອກ → ເຂົ້າ */
export const entryAmount = (e: MoneyEntry) => {
  if (e.kind === 'transfer') {
    const other = e.to_account && e.to_account.currency !== e.currency && e.to_amount !== null
      ? ` → ${moneyText(e.to_amount, e.to_account.currency)}` : '';
    return `${moneyText(e.amount, e.currency)}${other}`;
  }
  return `${e.kind === 'income' ? '+' : '−'}${moneyText(e.amount, e.currency)}`;
};

/** "ວັນຈັນ 22/12/2026" */
export const dayText = (date: string, t: (key: string) => string) => `${t(weekdayKey(date))} ${moment(date, 'YYYY-MM-DD').format('DD/MM/YYYY')}`;

/** ລາຍການຈັດກຸ່ມຕາມມື້ (ລຳດັບຕາມທີ່ api ສົ່ງ: ໃໝ່ສຸດກ່ອນ) */
export const groupByDay = (entries: MoneyEntry[]) => {
  const days: { date: string; entries: MoneyEntry[] }[] = [];
  for (const e of entries) {
    const last = days[days.length - 1];
    if (last?.date === e.entry_date) last.entries.push(e);
    else days.push({ date: e.entry_date, entries: [e] });
  }
  return days;
};

/** ແຖວລາຍການ: ໄອຄອນໝວດ, ຊື່, ບັນຊີ · ບັນທຶກ, ຈຳນວນ — ກົດ = ເບິ່ງລາຍລະອຽດ (ແລະ ຮູບໃບບິນ) */
export const EntryRow = ({ entry, onOpen, showDate }: { entry: MoneyEntry; onOpen: (entry: MoneyEntry) => void; showDate?: boolean }) => {
  const t = useT();
  const sub = [
    showDate ? moment(entry.entry_date, 'YYYY-MM-DD').format('DD/MM') : null,
    entry.kind === 'transfer' ? t('mnyTransfer') : entry.account?.name ?? t('mnyNoAccount'),
    entry.note,
  ].filter(Boolean).join(' · ');
  return (
    <button type="button" className="my-money-row" onClick={() => onOpen(entry)}>
      <CategoryIcon icon={entry.category?.icon} color={entry.category?.color} transfer={entry.kind === 'transfer'} />
      <span className="my-money-row-text">
        <b>{entryTitle(entry, t)}</b>
        <small>{sub}</small>
      </span>
      {entry.has_photo && <i className="fa-solid fa-image my-money-row-photo" title={t('mnyReceipt')} aria-label={t('mnyReceipt')} />}
      <b className={`my-money-amount is-${entry.kind}`}>{entryAmount(entry)}</b>
    </button>
  );
};

/** ຮູບໃບບິນຂອງລາຍການ — ໂຫຼດຜ່ານ API (ຕ້ອງມີ token) ບໍ່ແມ່ນ URL ສາທາລະນະ → object URL (ປິດ = ຄືນໜ່ວຍຄວາມຈຳ) */
export const useReceiptSrc = (entry: MoneyEntry | null | undefined) => {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const id = entry?.has_photo ? entry._uuid : null;
  useEffect(() => {
    setSrc(null);
    setFailed(false);
    if (!id) return undefined;
    let href: string | null = null;
    let alive = true;
    getApi(`/money/me/entries/${idOf({ _uuid: id })}/photo`, { responseType: 'blob' })
      .then((res) => {
        href = URL.createObjectURL(res.data as Blob);
        if (alive) setSrc(href);
        else URL.revokeObjectURL(href);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (href) URL.revokeObjectURL(href);
    };
  }, [id]);
  return { src, failed };
};

/** ຮູບໃບບິນ — ກົດ = ເປີດເຕັມໃນແຖບໃໝ່ */
const ReceiptPhoto = ({ entry }: { entry: MoneyEntry }) => {
  const t = useT();
  const { src, failed } = useReceiptSrc(entry);
  if (failed) return <p className="my-money-photo is-failed"><i className="fa-solid fa-image" /> {t('mnyReceiptFailed')}</p>;
  if (!src) return <div className="my-money-photo text-center py-4"><Loader size="sm" content={t('loadingDots')} /></div>;
  return (
    <a className="my-money-photo" href={src} target="_blank" rel="noreferrer" title={t('mnyReceiptOpen')}>
      <img src={src} alt={t('mnyReceipt')} />
    </a>
  );
};

/** ລາຍລະອຽດຂອງລາຍການ + ຮູບໃບບິນ — ລຶບ (ຊ້າຍລຸ່ມ), ປິດ, ແກ້ໄຂ */
export const EntryModal = ({ entry, onClose, onEdit, onDelete }: {
  entry: MoneyEntry;
  onClose: () => void;
  onEdit: (entry: MoneyEntry) => void;
  onDelete: (entry: MoneyEntry) => void;
}) => {
  const t = useT();
  const kindLabel = entry.kind === 'income' ? t('mnyIncome') : entry.kind === 'expense' ? t('mnyExpense') : t('mnyTransfer');
  const rows: [string, string][] = [
    [t('mnyDate'), dayText(entry.entry_date, t)],
    ...(entry.kind === 'transfer'
      ? [
        [t('mnyFromAccount'), entry.account?.name ?? t('mnyNoAccount')],
        [t('mnyToAccount'), entry.to_account?.name ?? t('mnyNoAccount')],
      ] as [string, string][]
      : [
        [t('mnyCategory'), entryTitle(entry, t)],
        [t('mnyAccount'), entry.account?.name ?? t('mnyNoAccount')],
      ] as [string, string][]),
    [t('mnyNote'), entry.note || '—'],
    [t('mnyRecordedAt'), moment(entry.createdAt).format('DD/MM/YYYY HH:mm')],
  ];
  return (
    <SettingModal title={kindLabel} hint={t('mnyOnlyYou')} icon={entry.kind === 'transfer' ? 'fa-right-left' : entry.kind === 'income' ? 'fa-arrow-down' : 'fa-arrow-up'}
      onClose={onClose} onSubmit={() => onEdit(entry)} noFields compact className={`my-money-modal is-mny-${entry.kind}`}
      closeLabel={t('close')} submit={{ label: t('edit'), icon: 'fa-pen' }} onDelete={() => onDelete(entry)}
    >
      <div className="my-money-detail">
        <div className="my-money-detail-head">
          <CategoryIcon icon={entry.category?.icon} color={entry.category?.color} transfer={entry.kind === 'transfer'} />
          <b className={`my-money-amount is-${entry.kind}`}>{entryAmount(entry)}</b>
        </div>
        <dl>
          {rows.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        {entry.has_photo && <ReceiptPhoto entry={entry} />}
      </div>
    </SettingModal>
  );
};

/** ຍອດຂອງແຕ່ລະສະກຸນ: ລາຍຮັບ, ລາຍຈ່າຍ, ຄົງເຫຼືອ (ບໍ່ນັບການໂອນ) */
export const MoneyTotalsStrip = ({ totals, empty }: { totals: MoneyTotals[]; empty?: string }) => {
  const t = useT();
  if (!totals.length) return empty ? <p className="my-money-totals is-empty">{empty}</p> : null;
  return (
    <div className="my-money-totals">
      {totals.map((row) => {
        const net = row.income - row.expense;
        return (
          <div key={row.currency} className="my-money-total">
            <span className="my-money-total-cur">{row.currency}</span>
            <span><small>{t('mnyIncome')}</small><b className="is-income">+{moneyText(row.income, row.currency)}</b></span>
            <span><small>{t('mnyExpense')}</small><b className="is-expense">−{moneyText(row.expense, row.currency)}</b></span>
            <span><small>{t('mnyNet')}</small><b className={net < 0 ? 'is-expense' : ''}>{net < 0 ? '−' : ''}{moneyText(Math.abs(net), row.currency)}</b></span>
          </div>
        );
      })}
    </div>
  );
};

/** ຍັງບໍ່ມີຫຍັງ — ບັນທຶກຢູ່ນີ້ ຫຼື ໃນ app (action = ປຸ່ມເພີ່ມ) */
export const MoneyEmpty = ({ text, action }: { text: string; action?: ReactNode }) => {
  const t = useT();
  return (
    <div className="acc-class-empty my-money-empty">
      <i className="fa-solid fa-piggy-bank" />
      <p>{text}</p>
      <small>{t('mnyRecordBoth')}</small>
      {action && <div className="my-money-empty-actions">{action}</div>}
    </div>
  );
};
