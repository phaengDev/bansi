import { useEffect, useState, type ReactNode } from 'react';
import { Checkbox } from 'rsuite';
import { getApi, postApi } from '../../../utils/configApi';
import DecimalInput from '../../../utils/DecimalInput';
import { useT } from '../../../context/LanguageContext';
import { SearchBox, SettingModal } from '../../account/setting/settingKit';
import { runSave } from '../../account/setting/settingApi';
import { HrAvatar } from '../hrKit';
import { fullName } from '../hrApi';
import { periodLabel } from '../attendance/attendanceApi';
import { isKip, payMoney, totalByCurrency, usePayCurrency, usePayMoney, type PayCurrency, type PayrollLine } from './payrollApi';
import { unitText } from './payBreakdown';
import { CurrencyChip, sameCurrency } from './payCurrencyKit';
import { WelfareFlags } from './welfareKit';

/**
 * ລາຍໄດ້ເພີ່ມ — api-bansi /extra-pay/* (ສະເພາະຜູ້ມີສິດເມນູເງິນເດືອນ). ແຕ່ລະບໍລິສັດຕັ້ງລາຍການເອງ (ຫົວຂໍ້ ເງິນເຄສ: ລູກຄ້າໃຊ້ບໍລິການ, ແພັກແກັດ …)
 * ແລ້ວປ້ອນທ້າຍເດືອນວ່າໃຜໄດ້ຈັກລາຍ: ລາຄາ × ຈຳນວນ = ລວມ. ໃບເງິນເດືອນຮ່າງລວມໃຫ້ທັນທີ; ສະລິບ ແລະ app ພະນັກງານສະແດງແຕ່ລະລາຍການ.
 * ExtraPayPicks = ລາຍການຕິກ + ລາຄາ × ຈຳນວນ ຂອງ 1 ຄົນ — ໃຊ້ທັງກ່ອງປ້ອນ ແລະ ຟອມແກ້ລາຍຄົນໃນໃບເງິນເດືອນ
 */
export type ExtraItem = {
  _uuid: number; name: string;
  /** ຫົວຂໍ້ໃຫຍ່ (ເງິນເຄສ …) — null = ບໍ່ມີ */
  grp: string | null;
  /** ລາຄາຕໍ່ 1 ທີ່ຕັ້ງໄວ້ (ກີບ) — ໃສ່ໃຫ້ກ່ອນຕອນປ້ອນ */
  price: number | null;
  taxable: number; in_sso: number; sort: number; status: number; used: number;
};
export type ExtraEntry = { item_id: number; price: number; qty: number; amount: number; paid: boolean; currency?: PayCurrency };
/** open = ປ້ອນໄດ້, locked = ໃບສົ່ງໃຫ້ບັນຊີ / ຈ່າຍແລ້ວ, missing = ມີໃບຮ່າງແລ້ວ ແຕ່ຄົນນີ້ບໍ່ຢູ່ໃນໃບ */
export type ExtraPerson = {
  _uuid: number; emp_code: string; first_name: string; last_name: string | null; profile_url: string | null; department_id: number; branch_id: number | null;
  position: { _uuid: number; position_name: string } | null;
  currency?: PayCurrency;
  state: 'open' | 'locked' | 'missing';
  entries: ExtraEntry[];
};
export type ExtraMonth = {
  period: string; current: string; start: string; end: string;
  items: ExtraItem[];
  payrolls: { _uuid: number; status: number; currency?: PayCurrency }[];
  data: ExtraPerson[];
};

/** ທີ່ກຳລັງປ້ອນຂອງ 1 ລາຍການ */
export type ExtraCalcValue = { price: number | null; qty: number | null };
/** ທີ່ກຳລັງປ້ອນຂອງ 1 ຄົນ: item_id → ລາຄາ, ຈຳນວນ (ບໍ່ຕິກ = ບໍ່ມີ) */
export type ExtraDraft = Record<number, ExtraCalcValue>;

const personTitle = (person: Pick<ExtraPerson, 'emp_code' | 'first_name' | 'last_name'>) => `${person.emp_code} ${fullName(person)}`;

/** ລາຄາ × ຈຳນວນ ປັດຕາມທົດສະນິຍົມຂອງສະກຸນ (ຄືກັບ api) */
export const calcAmount = (x: ExtraCalcValue | undefined, cur: Pick<PayCurrency, 'decimals'>) => {
  const k = 10 ** (Number(cur.decimals) || 0);
  return Math.round((Number(x?.price) || 0) * (Number(x?.qty) || 0) * k + 1e-6) / k;
};
/** ເລີ່ມປ້ອນ: ມີລາຄາຕັ້ງໄວ້ = ລໍປ້ອນຈຳນວນ, ບໍ່ມີ = ຈຳນວນ 1 ລໍປ້ອນລາຄາ. ລາຄາທີ່ຕັ້ງໄວ້ເປັນກີບ — ເງິນເດືອນສະກຸນອື່ນ ປ້ອນລາຄາເອງ */
export const startCalc = (item: ExtraItem, cur: PayCurrency): ExtraCalcValue => {
  const price = isKip(cur) ? item.price : null;
  return { price, qty: price ? null : 1 };
};
export const draftOfEntries = (entries: { item_id: number; price: number; qty: number }[]): ExtraDraft =>
  Object.fromEntries(entries.map((e) => [e.item_id, { price: e.price, qty: e.qty }]));
/** ລາຍໄດ້ເພີ່ມທີ່ຢູ່ໃນແຖວເງິນເດືອນ (allowance_items ທີ່ມີ extra_id) */
export const draftOfLine = (line: Pick<PayrollLine, 'allowance_items'>): ExtraDraft =>
  draftOfEntries((line.allowance_items ?? []).flatMap((x) => (x.extra_id ? [{ item_id: x.extra_id, price: x.price ?? x.amount, qty: x.qty ?? 1 }] : [])));
/** ສິ່ງທີ່ສົ່ງໃຫ້ api: ລາຍການທີ່ຕິກ + ລາຍການເກົ່າທີ່ຕິກອອກ (qty 0 = ລຶບ) */
export const entriesOfDraft = (draft: ExtraDraft, before: ExtraDraft) => [...new Set([...Object.keys(before), ...Object.keys(draft)])]
  .map((id) => ({ item_id: Number(id), price: Number(draft[Number(id)]?.price) || 0, qty: Number(draft[Number(id)]?.qty) || 0 }));
/** ລາຍການທີ່ສະແດງໃຫ້ເລືອກ: ທີ່ເປີດຢູ່ + ທີ່ປິດແລ້ວແຕ່ຄົນນີ້ມີຢູ່ */
export const pickableItems = (items: ExtraItem[], before: ExtraDraft) => items.filter((x) => x.status === 1 || before[x._uuid]);
export const draftHasEmpty = (draft: ExtraDraft) => Object.values(draft).some((x) => !(Number(x.price) > 0 && Number(x.qty) > 0));
/** ແຍກຕາມຫົວຂໍ້ (ລາຍການຫົວຂໍ້ດຽວກັນຢູ່ຕິດກັນແລ້ວ — api); ບໍ່ມີຫົວຂໍ້ = '' */
export const itemGroups = <T extends { grp: string | null }>(items: T[]) =>
  [...new Set(items.map((x) => x.grp ?? ''))].map((grp) => ({ grp, items: items.filter((x) => (x.grp ?? '') === grp) }));

// ລາຍການຂອງບໍລິສັດ — ຟອມແກ້ລາຍຄົນເປີດຫຼາຍເທື່ອຕິດຕໍ່ກັນ ຈຶ່ງຈື່ໄວ້; ໜ້າລາຍໄດ້ເພີ່ມໄດ້ຂອງໃໝ່ມາແທນ (primeExtraItems)
let itemsCache: Promise<ExtraItem[]> | null = null;
export const primeExtraItems = (items: ExtraItem[]) => {
  itemsCache = Promise.resolve(items);
};
export const useExtraItems = () => {
  const [items, setItems] = useState<ExtraItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    itemsCache ??= getApi('/extra-pay/item/fetch').then((res) => (res.data?.data ?? []) as ExtraItem[]).catch((error) => {
      itemsCache = null;
      throw error;
    });
    itemsCache.then((list) => alive && setItems(list)).catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, []);
  return items;
};

/** ຊ່ອງປ້ອນ: ລາຄາ × ຈຳນວນ = ລວມ (ສະກຸນເງິນເດືອນຂອງຄົນ) */
const ExtraCalc = ({ value, onChange, currency, label, focus }: {
  value: ExtraCalcValue;
  onChange: (next: ExtraCalcValue) => void;
  currency: PayCurrency;
  /** ຊື່ລາຍການ / ຊື່ຄົນ — ສຳລັບ screen reader */
  label: string;
  /** ໄປຊ່ອງທີ່ຍັງຫວ່າງເລີຍຕອນເປີດ */
  focus?: boolean;
}) => {
  const t = useT();
  const fx = usePayMoney(currency);
  const amount = calcAmount(value, currency);
  return (
    <div className="xp-calc">
      <DecimalInput className="xp-price" value={value.price} formatter={fx.formatter} prefix={fx.symbol} placeholder={t('xpPrice')}
        aria-label={`${label} · ${t('xpPrice')}`} autoFocus={focus && value.price === null} onChange={(v) => onChange({ ...value, price: v })}
      />
      <i>×</i>
      <DecimalInput className="xp-qty" value={value.qty} placeholder={t('xpQty')}
        aria-label={`${label} · ${t('xpQty')}`} autoFocus={focus && value.price !== null && value.qty === null} onChange={(v) => onChange({ ...value, qty: v })}
      />
      <i>=</i>
      <b className={amount ? '' : 'is-zero'}>{amount ? fx.money(amount) : '—'}</b>
    </div>
  );
};

/** ຫົວຖັນຂອງ ExtraCalc — ຊື່ຊ່ອງຍັງເຫັນຢູ່ ເຖິງປ້ອນແລ້ວ */
const CalcHead = ({ children }: { children: ReactNode }) => {
  const t = useT();
  return (
    <div className="wf-picks-head xp-head">
      <span>{children}</span>
      <div className="xp-calc" aria-hidden><span>{t('xpPrice')}</span><i /><span>{t('xpQty')}</span><i /><span>{t('xpSum')}</span></div>
    </div>
  );
};

/** ລາຍການຕິກຂອງ 1 ຄົນ ແຍກຕາມຫົວຂໍ້ — ຕິກ = ເປີດຊ່ອງ ລາຄາ × ຈຳນວນ (ພະນັກງານເຫັນໃນສະລິບ); tried = ເຕືອນຊ່ອງທີ່ຍັງຫວ່າງ */
export const ExtraPayPicks = ({ items, draft, onChange, currency, tried, head, autoFocus }: {
  items: ExtraItem[];
  draft: ExtraDraft;
  onChange: (next: ExtraDraft) => void;
  currency?: PayCurrency;
  tried?: boolean;
  head?: ReactNode;
  /** ຕິກແລ້ວ ໄປຊ່ອງທີ່ຕ້ອງປ້ອນເລີຍ */
  autoFocus?: boolean;
}) => {
  const t = useT();
  const fx = usePayMoney(currency);
  const sumOf = (list: ExtraItem[]) => list.reduce((n, x) => n + calcAmount(draft[x._uuid], fx.cur), 0);
  const chosen = items.filter((x) => draft[x._uuid]);
  const groups = itemGroups(items);
  const toggle = (item: ExtraItem, on: boolean) => {
    const next = { ...draft };
    if (on) next[item._uuid] = startCalc(item, fx.cur);
    else delete next[item._uuid];
    onChange(next);
  };
  return (
    <div className="is-wide wf-picks xp-picks" role="group" aria-label={t('xpTitle')}>
      <CalcHead><i className="fa-solid fa-list-check" /> {head ?? t('xpPickHint')}</CalcHead>
      {groups.map(({ grp, items: list }) => (
        <div key={grp} className="xp-group" role="group" aria-label={grp || t('xpTitle')}>
          {(!!grp || groups.length > 1) && <p className="xp-group-head"><span>{grp || t('xpTitle')}</span>{sumOf(list) > 0 && <b>{fx.money(sumOf(list))}</b>}</p>}
          {list.map((x) => {
            const p = draft[x._uuid];
            const error = !!tried && !!p && draftHasEmpty({ 0: p });
            return (
              <div key={x._uuid} className={`wf-pick${p ? ' is-on' : ''}${error ? ' is-error' : ''}`}>
                <Checkbox className="wf-pick-check" checked={!!p} onChange={(_, on) => toggle(x, on)}>
                  <b>{x.name}</b>
                  {x.status !== 1 && <small>{t('xpClosed')}</small>}
                  <WelfareFlags item={x} />
                </Checkbox>
                {p && <ExtraCalc value={p} onChange={(next) => onChange({ ...draft, [x._uuid]: next })} currency={fx.cur} label={x.name} focus={autoFocus} />}
                {error && <small className="wf-pick-error"><i className="fa-solid fa-circle-exclamation" /> {t('xpCalcRequired')}</small>}
              </div>
            );
          })}
        </div>
      ))}
      {!!chosen.length && (
        <p className="wf-picks-total">
          <span>{t('xpTitle')} · {chosen.length} {t('wfItemsCount')}</span>
          <b>{fx.money(sumOf(chosen))}</b>
        </p>
      )}
    </div>
  );
};

/** ປ້ອນຂອງ 1 ຄົນ ທຸກລາຍການ (1 ເດືອນ) */
export const ExtraPersonModal = ({ period, person, items, onClose, onSaved }: {
  period: string;
  person: ExtraPerson;
  items: ExtraItem[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [before] = useState(() => draftOfEntries(person.entries));
  const [draft, setDraft] = useState<ExtraDraft>(before);
  const submit = async () => {
    setTried(true);
    if (draftHasEmpty(draft)) return;
    const entries = entriesOfDraft(draft, before).map((e) => ({ ...e, employee_id: person._uuid }));
    if (!entries.length) return onClose();
    if (await runSave(() => postApi('/extra-pay/save', { period, entries }), setSaving)) {
      onSaved();
      onClose();
    }
  };
  const other = person.entries.filter((e) => !e.paid);
  return (
    <SettingModal title={`${t('xpTitle')} ${periodLabel(period)}`} hint={personTitle(person)} icon="fa-sack-dollar" saving={saving}
      onClose={onClose} onSubmit={submit} keyboard={false} className="xp-modal"
    >
      <div className="acc-book-grid">
        <ExtraPayPicks items={pickableItems(items, before)} draft={draft} onChange={setDraft} currency={person.currency} tried={tried} autoFocus />
        {!!other.length && (
          <p className="is-wide hr-note is-warn">
            <i className="fa-solid fa-triangle-exclamation" /> {t('xpOtherCurrency').replace('{n}', person.currency?.code ?? 'LAK')}
          </p>
        )}
        <p className="is-wide hr-note"><i className="fa-solid fa-mobile-screen" /> {t('xpAppHint')}</p>
      </div>
    </SettingModal>
  );
};

/** ປ້ອນ 1 ລາຍການ ໃຫ້ຫຼາຍຄົນເທື່ອດຽວ — ຈຳນວນຫວ່າງ = ບໍ່ໄດ້ຮັບ; ສົ່ງສະເພາະຄົນທີ່ປ່ຽນ */
export const ExtraItemModal = ({ period, item, people, lineOf, onClose, onSaved }: {
  period: string;
  item: ExtraItem;
  /** ຄົນທີ່ປ້ອນໄດ້ (ໃບເງິນເດືອນຍັງບໍ່ລັອກ) */
  people: ExtraPerson[];
  lineOf: (person: ExtraPerson) => string;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const company = usePayCurrency();
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [keyword, setKeyword] = useState('');
  const curOf = (p: ExtraPerson) => p.currency ?? company;
  const [before] = useState<ExtraDraft>(() => Object.fromEntries(people.flatMap((p) => {
    const entry = p.entries.find((e) => e.item_id === item._uuid);
    return entry ? [[p._uuid, { price: entry.price, qty: entry.qty }]] : [];
  })));
  const [draft, setDraft] = useState<ExtraDraft>(before);
  // ຍັງບໍ່ປ້ອນ = ລາຄາທີ່ຕັ້ງໄວ້ + ຈຳນວນຫວ່າງ
  const valueOf = (p: ExtraPerson): ExtraCalcValue => draft[p._uuid] ?? { price: startCalc(item, curOf(p)).price, qty: null };
  const amountOf = (p: ExtraPerson) => calcAmount(valueOf(p), curOf(p));
  const setValue = (p: ExtraPerson, next: ExtraCalcValue) => {
    // ລາຍການບໍ່ມີລາຄາຕັ້ງໄວ້: ປ້ອນແຕ່ລາຄາ = ໄດ້ 1
    const priceOnly = next.price && next.qty === null && !valueOf(p).price;
    setDraft((prev) => ({ ...prev, [p._uuid]: priceOnly ? { ...next, qty: 1 } : next }));
  };
  const missingPrice = (p: ExtraPerson) => Number(valueOf(p).qty) > 0 && !(Number(valueOf(p).price) > 0);
  const changed = people.filter((p) => {
    const was = before[p._uuid];
    const now = valueOf(p);
    const on = Number(now.qty) > 0;
    return on ? was?.price !== now.price || was?.qty !== now.qty : !!was;
  });
  const receiving = people.filter((p) => amountOf(p) > 0);
  const q = keyword.trim().toLowerCase();
  const shown = people.filter((p) => !q || `${personTitle(p)} ${p.position?.position_name ?? ''}`.toLowerCase().includes(q));

  const submit = async () => {
    setTried(true);
    if (changed.some(missingPrice)) return setKeyword('');
    const entries = changed.map((p) => ({ employee_id: p._uuid, item_id: item._uuid, price: valueOf(p).price ?? 0, qty: valueOf(p).qty ?? 0 }));
    if (await runSave(() => postApi('/extra-pay/save', { period, entries }), setSaving)) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={item.grp ? `${item.grp} · ${item.name}` : item.name} hint={`${t('xpTitle')} ${periodLabel(period)}`} icon="fa-sack-dollar" saving={saving}
      onClose={onClose} onSubmit={submit} keyboard={false} wide className="xp-modal"
      submit={{ label: changed.length ? `${t('save')} (${changed.length})` : t('save'), disabled: !changed.length }}
    >
      <div className="acc-book-grid">
        <div className="is-wide xp-item-tools">
          <p><i className="fa-solid fa-circle-info" /> {t('xpItemHint')}</p>
          {people.length > 8 && <SearchBox value={keyword} onChange={setKeyword} placeholder={t('search')} />}
        </div>
        <div className="is-wide wf-picks xp-picks xp-people">
          <CalcHead><i className="fa-solid fa-users" /> {t('hrEmployee')}</CalcHead>
          {shown.map((p) => {
            const cur = curOf(p);
            const error = tried && missingPrice(p);
            return (
              <div key={p._uuid} className={`wf-pick${amountOf(p) > 0 ? ' is-on' : ''}${error ? ' is-error' : ''}`}>
                <span className="hr-person wf-person">
                  <HrAvatar url={p.profile_url} name={p.first_name} size="sm" />
                  <span>
                    <b>{fullName(p)}{!sameCurrency(cur, company) && <> <CurrencyChip currency={cur} /></>}</b>
                    <small>{lineOf(p)}</small>
                  </span>
                </span>
                <ExtraCalc value={valueOf(p)} onChange={(next) => setValue(p, next)} currency={cur} label={fullName(p)} />
                {error && <small className="wf-pick-error"><i className="fa-solid fa-circle-exclamation" /> {t('xpCalcRequired')}</small>}
              </div>
            );
          })}
          {!shown.length && <p className="al-empty">{t('noData')}</p>}
          <p className="wf-picks-total">
            <span>{receiving.length} {t('hrPeople')}</span>
            <b>{totalByCurrency(receiving, amountOf, company)}</b>
          </p>
        </div>
      </div>
    </SettingModal>
  );
};

/** ປ້າຍ 1 ລາຍການຂອງຄົນ: ຊື່, ຈຳນວນ × ລາຄາ, ຍອດ — ຍອດສະກຸນອື່ນ (ບໍ່ເຂົ້າໃບເງິນເດືອນ) ເປັນສີແດງ */
export const ExtraTag = ({ entry, name, currency, disabled, onClick }: {
  entry: ExtraEntry; name: string; currency: PayCurrency; disabled?: boolean; onClick: () => void;
}) => {
  const t = useT();
  const calc = unitText(entry, entry.currency ?? currency);
  return (
    <button type="button" className={`wf-tag${entry.paid ? '' : ' is-ending'}`} disabled={disabled} onClick={onClick}
      title={entry.paid ? undefined : t('xpOtherCurrency').replace('{n}', currency.code)}
    >
      <span>{name}{calc && <em className="xp-tag-note"> · {calc}</em>}</span>
      <b>{payMoney(entry.amount, entry.currency ?? currency)}</b>
    </button>
  );
};
