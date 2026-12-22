import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from 'react';
import { DatePicker, Form, Input, Loader, NumberInput, SelectPicker } from 'rsuite';
import moment from 'moment';
import { deleteApi, formatNumber, postApi, putApi } from '../../utils/configApi';
import { getErrorMessage } from '../../utils/useCRUD';
import { Notific } from '../../utils/Notification';
import { useT } from '../../context/LanguageContext';
import { payFormatter } from '../hr/payroll/payrollApi';
import { ChoiceTiles, FormStep, SettingModal } from '../account/setting/settingKit';
import { idOf } from './meApi';
import {
  ACCOUNT_KIND_LABELS, AccountIcon, CURRENCY, CURRENCY_LABEL, CURRENCY_ORDER, CategoryIcon, EntryModal, entryAmount, entryTitle, moneyChanged,
  moneyText, useMoneyData, useReceiptSrc,
  type MoneyAccount, type MoneyAccountKind, type MoneyBank, type MoneyCategory, type MoneyCurrency, type MoneyEntry, type MoneyEntryKind,
} from './moneyKit';

/**
 * ບັນທຶກ / ແກ້ໄຂ / ລຶບ ລາຍການ ແລະ ບັນຊີ ເງິນສ່ວນຕົວ (POST/PUT/DELETE /money/me/…) — ຂັ້ນຕອນດຽວກັບ app ພະນັກງານ
 * (ປະເພດ → ບັນຊີ + ໝວດ → ບັນທຶກ + ໃບບິນ). ໃຊ້ຜ່ານ useMoneyActions ໃນທຸກໜ້າ (ພາບລວມ, ລາຍການ, ບັນຊີ)
 */

/** ບັນຊີທີ່ໃຊ້ລ່າສຸດ — ລາຍການໃໝ່ເລືອກບັນຊີນີ້ໃຫ້ກ່ອນ (ຄື app) */
const LAST_ACCOUNT_KEY = 'myMoneyLastAccount';
/** ຮູບໃບບິນ: JPG / PNG / WEBP ≤ 5MB (multer ຂອງ api); ຮູບໃຫຍ່ຫຍໍ້ລົງກ່ອນສົ່ງ (ອ່ານໄດ້ ແລະ ສົ່ງໄວ) */
const PHOTO_TYPES = /^image\/(jpeg|png|webp)$/;
const MAX_PHOTO = 5 * 1024 * 1024;
const PHOTO_EDGE = 1600;
const NOTE_MAX = 500;
const NAME_MAX = 60;
const ACCOUNT_NO = /^[0-9A-Za-z\- ]{1,30}$/;

const KIND_ICON: Record<MoneyEntryKind, string> = { expense: 'fa-arrow-up', income: 'fa-arrow-down', transfer: 'fa-right-left' };
const ACCOUNT_KIND_ICON: Record<MoneyAccountKind, string> = { cash: 'fa-money-bill-wave', bank: 'fa-building-columns', wallet: 'fa-mobile-screen' };

/** ຈຳນວນເງິນຕາມສະກຸນ — ກີບບໍ່ມີທົດສະນິຍົມ, ບາດ / ໂດລາ 2 ຕຳແໜ່ງ; ຫວ່າງ = null */
const AmountInput = ({ value, onChange, currency, disabled }: {
  value: number | null;
  onChange: (value: number | null) => void;
  currency: MoneyCurrency;
  disabled?: boolean;
}) => {
  const cur = CURRENCY[currency];
  return (
    <NumberInput value={value ?? ''} disabled={disabled} formatter={payFormatter(cur)} controls={false} prefix={cur.symbol} min={0}
      onChange={(v) => {
        const n = Number(String(v ?? '').replace(/,/g, ''));
        onChange(v === '' || v === null || !Number.isFinite(n) ? null : Math.max(0, n));
      }}
    />
  );
};

/** ປັດຕາມສະກຸນ (ກີບ = ເຕັມ) */
const roundTo = (value: number, currency: MoneyCurrency) => {
  const f = 10 ** CURRENCY[currency].decimals;
  return Math.round(value * f) / f;
};

/** ອັດຕາແລກ "1 $ = 21,500 ₭" (ສະກຸນໃຫຍ່ກວ່າຢູ່ໜ້າ) */
const rateText = (from: MoneyCurrency, fromAmount: number, to: MoneyCurrency, toAmount: number) => {
  if (!(fromAmount > 0) || !(toAmount > 0)) return null;
  const [big, small, rate] = fromAmount < toAmount ? [from, to, toAmount / fromAmount] : [to, from, fromAmount / toAmount];
  return `1 ${CURRENCY[big].symbol} = ${formatNumber(Math.round(rate * 100) / 100)} ${CURRENCY[small].symbol}`;
};

/** ຫຍໍ້ຮູບໃຫຍ່ (ດ້ານຍາວ ≤ 1600px) ເປັນ JPG — ຮູບນ້ອຍຢູ່ແລ້ວ ສົ່ງຄືເກົ່າ */
const shrinkPhoto = async (file: File): Promise<File> => {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const scale = Math.min(1, PHOTO_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && file.size <= 1.5 * 1024 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'receipt'}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
};

type AccountOption = { value: number; label: string; account: Pick<MoneyAccount, 'name' | 'kind' | 'currency'> & { logo: string | null; balance: number | null; active: boolean } };

/** ແຖວບັນຊີໃນ dropdown — ໂລໂກ້, ຊື່, ສະກຸນ, ຍອດປັດຈຸບັນ (ບັນຊີທີ່ລຶບແລ້ວຂອງລາຍການເກົ່າ = ປ້າຍ "ລຶບແລ້ວ") */
const AccountLine = ({ option, compact }: { option?: AccountOption; compact?: boolean }) => {
  const t = useT();
  if (!option) return null;
  const a = option.account;
  return (
    <span className={`my-money-opt${compact ? ' is-compact' : ''}`}>
      <AccountIcon kind={a.kind} logo={a.logo} />
      <b>{a.name}</b>
      <em>{a.currency}</em>
      {!a.active && <small className="is-deleted">{t('mnyDeleted')}</small>}
      {a.balance !== null && !compact && <small className={a.balance < 0 ? 'is-expense' : ''}>{moneyText(a.balance, a.currency)}</small>}
    </span>
  );
};

const AccountPicker = ({ options, value, onChange, disabled, placeholder }: {
  options: AccountOption[];
  value: number | null;
  onChange: (value: number) => void;
  disabled?: boolean;
  placeholder?: string;
}) => {
  const t = useT();
  const byId = new Map(options.map((o) => [o.value, o]));
  return (
    <SelectPicker block cleanable={false} searchable={options.length > 8} disabled={disabled} placeholder={placeholder ?? t('select')}
      data={options} value={value} onChange={(v) => v !== null && onChange(v)}
      popupClassName="acc-book-menu my-money-menu" locale={{ searchPlaceholder: t('search'), noResultsText: t('mnyNoAccountsCur') }}
      renderOption={(_, item) => <AccountLine option={byId.get(item.value as number)} />}
      renderValue={(v) => <AccountLine option={byId.get(v)} compact />}
    />
  );
};

type CategoryOption = { value: number; label: string; category: Pick<MoneyCategory, 'name' | 'icon' | 'color' | 'group'>; sub: boolean };

/** ໝວດ: ໝວດໃຫຍ່ ແລ້ວປະເພດຍ່ອຍຂອງມັນ (ຫຍໍ້ໜ້າ) — ເລືອກໄດ້ທັງໝວດໃຫຍ່ ແລະ ປະເພດ (ຄື app) */
const CategoryLine = ({ option, compact }: { option?: CategoryOption; compact?: boolean }) => {
  if (!option) return null;
  const c = option.category;
  return (
    <span className={`my-money-opt${option.sub && !compact ? ' is-sub' : ''}${compact ? ' is-compact' : ''}`}>
      <CategoryIcon icon={c.icon} color={c.color} />
      {compact && c.group ? <b>{c.group} › {c.name}</b> : <b>{c.name}</b>}
    </span>
  );
};

const CategoryPicker = ({ options, value, onChange }: { options: CategoryOption[]; value: number | null; onChange: (value: number) => void }) => {
  const t = useT();
  const byId = new Map(options.map((o) => [o.value, o]));
  return (
    <SelectPicker block cleanable={false} searchable={options.length > 8} placeholder={t('mnyPickCategory')}
      data={options} value={value} onChange={(v) => v !== null && onChange(v)}
      popupClassName="acc-book-menu my-money-menu" locale={{ searchPlaceholder: t('search'), noResultsText: t('mnyNoCategories') }}
      renderOption={(_, item) => <CategoryLine option={byId.get(item.value as number)} />}
      renderValue={(v) => <CategoryLine option={byId.get(v)} compact />}
    />
  );
};

/** ຮູບໃບບິນ: ເລືອກໃໝ່ / ເບິ່ງ / ເອົາອອກ — ຮູບເກົ່າຂອງລາຍການໂຫຼດຜ່ານ API */
const PhotoField = ({ entry, file, preview, removed, onPick, onClear }: {
  entry?: MoneyEntry | null;
  file: File | null;
  preview: string | null;
  removed: boolean;
  onPick: (file: File) => void;
  onClear: () => void;
}) => {
  const t = useT();
  const old = useReceiptSrc(!file && !removed ? entry : null);
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const next = e.target.files?.[0];
    e.target.value = '';
    if (!next) return;
    if (!PHOTO_TYPES.test(next.type)) return Notific.warning('mnyPhotoType');
    onPick(next);
  };
  const hasOld = !!entry?.has_photo && !removed && !file;
  if (!file && !hasOld) {
    return (
      <label className="acs-logo-pick">
        <span className="acs-logo-preview"><i className="fa-solid fa-receipt" /></span>
        <span className="acs-logo-text">
          <b><i className="fa-solid fa-upload" /> {t('mnyPhotoPick')}</b>
          <small>JPG, PNG, WEBP · ≤ 5MB</small>
        </span>
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
      </label>
    );
  }
  const src = file ? preview : old.src;
  return (
    <div className="acc-jr-file-card">
      <span className="acc-jr-file-thumb">
        {src ? <img src={src} alt="" /> : old.failed ? <i className="fa-solid fa-image" /> : <Loader size="xs" />}
      </span>
      <span className="acc-jr-file-name">
        <b>{file ? file.name : t('mnyReceipt')}</b>
        {file ? <small>{formatNumber(Math.round(file.size / 1024))} KB</small> : src && <a href={src} target="_blank" rel="noreferrer">{t('mnyReceiptOpen')}</a>}
      </span>
      <label className="acc-jr-file-remove my-money-photo-change" title={t('mnyPhotoChange')} aria-label={t('mnyPhotoChange')}>
        <i className="fa-solid fa-arrows-rotate" />
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
      </label>
      <button type="button" className="acc-jr-file-remove" onClick={onClear} aria-label={t('mnyPhotoRemove')} title={t('mnyPhotoRemove')}>
        <i className="fa-solid fa-trash" />
      </button>
    </div>
  );
};

/** ຊ່ອງໃນຟອມ (label + * + ຄຳແນະນຳ) — ຄືຟອມອື່ນໃນ "ຂອງຂ້ອຍ" */
const Field = ({ label, required, hint, wide, children }: { label: string; required?: boolean; hint?: ReactNode; wide?: boolean; children: ReactNode }) => (
  <div className={`rs-form-group${wide ? ' is-wide' : ''}`}>
    <label className="form-label">{label}{required && <span className="text-danger">*</span>}</label>
    {children}
    {hint && <small className="pay-field-hint">{hint}</small>}
  </div>
);

/**
 * ຟອມລາຍການ: ເພີ່ມໃໝ່ (kind / accountId ເລີ່ມຕົ້ນ ຕາມປຸ່ມທີ່ກົດ) ຫຼື ແກ້ໄຂ. ລາຍການທີ່ມີແລ້ວ: ໂອນ ↔ ຮັບ/ຈ່າຍ ປ່ຽນກັນບໍ່ໄດ້ (ຄື api);
 * ບັນຊີ / ໝວດ ທີ່ຖືກລຶບແລ້ວຂອງລາຍການເກົ່າ ຍັງສະແດງໃຫ້ (ບັນທຶກໄດ້ໂດຍບໍ່ຕ້ອງປ່ຽນ)
 */
const MoneyEntryForm = ({ entry, kind: startKind = 'expense', accountId: startAccount, accounts, onClose }: {
  entry?: MoneyEntry | null;
  kind?: MoneyEntryKind;
  accountId?: number | null;
  accounts: MoneyAccount[];
  onClose: () => void;
}) => {
  const t = useT();
  const editing = !!entry;
  const { data: categoryData } = useMoneyData<{ data: MoneyCategory[] }>('/money/me/categories');
  const [kind, setKind] = useState<MoneyEntryKind>(entry?.kind ?? startKind);
  const [accountId, setAccountId] = useState<number | null>(() => {
    if (entry) return entry.account_id;
    const ids = accounts.map((a) => a._uuid);
    const last = Number(localStorage.getItem(LAST_ACCOUNT_KEY)) || null;
    return [startAccount ?? null, last].find((id) => id && ids.includes(id)) ?? ids[0] ?? null;
  });
  const [toAccountId, setToAccountId] = useState<number | null>(entry?.to_account_id ?? null);
  const [categoryId, setCategoryId] = useState<number | null>(entry && entry.kind !== 'transfer' ? entry.category_id : null);
  const [amount, setAmount] = useState<number | null>(entry?.amount ?? null);
  const [toAmount, setToAmount] = useState<number | null>(entry?.to_amount ?? null);
  const [date, setDate] = useState<Date>(() => (entry ? moment(entry.entry_date, 'YYYY-MM-DD').toDate() : new Date()));
  const [note, setNote] = useState(entry?.note ?? '');
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const transfer = kind === 'transfer';

  // ບັນຊີໃຫ້ເລືອກ + ບັນຊີເດີມຂອງລາຍການ (ຖ້າຖືກລຶບແລ້ວ)
  const accountOptions = useMemo(() => {
    const list: AccountOption[] = accounts.map((a) => ({
      value: a._uuid, label: a.name, account: { name: a.name, kind: a.kind, currency: a.currency, logo: a.bank?.logo ?? null, balance: a.balance, active: true },
    }));
    for (const [id, old] of [[entry?.account_id, entry?.account], [entry?.to_account_id, entry?.to_account]] as const) {
      if (id && old && !list.some((o) => o.value === id)) {
        list.push({ value: id, label: old.name, account: { name: old.name, kind: old.kind, currency: old.currency, logo: old.logo, balance: null, active: false } });
      }
    }
    return list;
  }, [accounts, entry]);
  const currencyOf = (id: number | null) => accountOptions.find((o) => o.value === id)?.account.currency;
  const currency = currencyOf(accountId) ?? 'LAK';
  const toCurrency = currencyOf(toAccountId);
  const exchange = transfer && !!toCurrency && toCurrency !== currency;

  // ໝວດຂອງປະເພດທີ່ເລືອກ: ໝວດໃຫຍ່ ຕາມດ້ວຍປະເພດຍ່ອຍ + ໝວດເດີມຂອງລາຍການ (ຖ້າຖືກລຶບແລ້ວ)
  const categoryOptions = useMemo(() => {
    if (transfer) return [];
    const all = (categoryData?.data ?? []).filter((c) => c.kind === kind);
    const list: CategoryOption[] = [];
    for (const g of all.filter((c) => !c.parent_id)) {
      list.push({ value: g._uuid, label: g.name, category: g, sub: false });
      for (const c of all.filter((x) => x.parent_id === g._uuid)) list.push({ value: c._uuid, label: `${g.name} ${c.name}`, category: c, sub: true });
    }
    if (entry && entry.kind === kind && entry.category_id && entry.category && !list.some((o) => o.value === entry.category_id)) {
      const sub = !!entry.group_id && entry.group_id !== entry.category_id;
      list.push({ value: entry.category_id, label: entry.category.name, category: { ...entry.category, group: sub ? entry.category.group : null }, sub: false });
    }
    return list;
  }, [categoryData, kind, transfer, entry]);

  const changeKind = (next: MoneyEntryKind) => {
    setKind(next);
    if (next === 'transfer') setCategoryId(null);
    else if (!(categoryData?.data ?? []).some((c) => c._uuid === categoryId && c.kind === next)) setCategoryId(null);
  };
  const changeAccount = (id: number) => {
    setAccountId(id);
    if (toAccountId === id) setToAccountId(null);
    const cur = currencyOf(id);
    if (cur && amount !== null) setAmount(roundTo(amount, cur));
  };
  const changeToAccount = (id: number) => {
    setToAccountId(id);
    const cur = currencyOf(id);
    if (cur && toAmount !== null) setToAmount(roundTo(toAmount, cur));
  };
  const pickPhoto = async (file: File) => {
    const small = await shrinkPhoto(file);
    if (small.size > MAX_PHOTO) return Notific.warning('mnyPhotoSize');
    setPhoto(small);
    setPreview(URL.createObjectURL(small));
  };
  const clearPhoto = () => {
    setPhoto(null);
    setPreview(null);
    if (entry?.has_photo) setRemovePhoto(true);
  };

  const ready = !!accountId && (amount ?? 0) > 0 && (transfer ? !!toAccountId && toAccountId !== accountId && (!exchange || (toAmount ?? 0) > 0) : !!categoryId);

  const submit = async () => {
    if (!accountId) return Notific.warning('mnyNeedAccount');
    if (!((amount ?? 0) > 0)) return Notific.warning('mnyNeedAmount');
    if (transfer) {
      if (!toAccountId) return Notific.warning('mnyNeedToAccount');
      if (toAccountId === accountId) return Notific.warning('mnySameAccount');
      if (exchange && !((toAmount ?? 0) > 0)) return Notific.warning('mnyNeedToAmount');
    } else if (!categoryId) {
      return Notific.warning('mnyNeedCategory');
    }
    const body = new FormData();
    body.append('kind', kind);
    body.append('account_id', String(accountId));
    body.append('amount', String(roundTo(amount!, currency)));
    body.append('entry_date', moment(date).format('YYYY-MM-DD'));
    body.append('note', note.trim());
    if (transfer) {
      body.append('to_account_id', String(toAccountId));
      if (exchange) body.append('to_amount', String(roundTo(toAmount!, toCurrency!)));
    } else {
      body.append('category_id', String(categoryId));
    }
    if (photo) body.append('photo', photo, photo.name);
    else if (removePhoto) body.append('remove_photo', '1');
    try {
      setSaving(true);
      const res = entry ? await putApi(`/money/me/entries/${idOf(entry)}`, body) : await postApi('/money/me/entries', body);
      localStorage.setItem(LAST_ACCOUNT_KEY, String(accountId));
      Notific.success(res.data?.message ?? t('saveSuccessDone'));
      moneyChanged();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  // ລາຍການທີ່ມີແລ້ວ: ໂອນ = ໂອນຢ່າງດຽວ, ຮັບ/ຈ່າຍ = ສະລັບກັນໄດ້ແຕ່ບໍ່ເປັນໂອນ
  const kindOptions = ([
    { value: 'expense', label: t('mnyExpense'), icon: KIND_ICON.expense, hint: t('mnyExpenseHint') },
    { value: 'income', label: t('mnyIncome'), icon: KIND_ICON.income, hint: t('mnyIncomeHint') },
    { value: 'transfer', label: t('mnyTransfer'), icon: KIND_ICON.transfer, hint: t('mnyTransferHint') },
  ] as { value: MoneyEntryKind; label: string; icon: string; hint: string }[])
    .filter((o) => !entry || (entry.kind === 'transfer' ? o.value === 'transfer' : o.value !== 'transfer'));
  const toOptions = accountOptions.filter((o) => o.value !== accountId && (o.account.active || o.value === entry?.to_account_id));
  const fromLabel = kind === 'expense' ? t('mnyPayFrom') : kind === 'income' ? t('mnyPayInto') : t('mnyTransferFrom');
  const rate = exchange ? rateText(currency, amount ?? 0, toCurrency!, toAmount ?? 0) : null;
  const latest = moment().add(1, 'year').endOf('year');

  return (
    <SettingModal title={t(editing ? 'mnyEditEntry' : 'mnyNewEntry')} hint={t('mnyFormHint')} icon={KIND_ICON[kind]} saving={saving} onClose={onClose} onSubmit={submit}
      wide keyboard={false} className={`is-steps my-money-form is-mny-${kind}`}
      submit={{ label: t(editing ? 'mnySaveEdit' : 'save'), icon: 'fa-check', disabled: !ready }}
    >
      <Form fluid>
        <FormStep no={1} done={(amount ?? 0) > 0} title={t('mnyStepWhat')} hint={t('mnyStepWhatHint')}
          note={(amount ?? 0) > 0 ? <b className={`my-money-amount is-${kind}`}>{kind === 'income' ? '+' : kind === 'expense' ? '−' : ''}{moneyText(amount!, currency)}</b> : undefined}
        >
          <ChoiceTiles<MoneyEntryKind> className="is-wide" label={t('mnyKind')} value={kind} onChange={changeKind} options={kindOptions} disabled={kindOptions.length < 2} />
          <Field label={transfer ? t('mnyAmountOut') : t('mnyAmount')} required>
            <AmountInput value={amount} onChange={setAmount} currency={currency} />
          </Field>
          <Field label={t('mnyDate')} required>
            <DatePicker value={date} onChange={(d) => d && setDate(d)} format="dd/MM/yyyy" oneTap block cleanable={false}
              shouldDisableDate={(d) => moment(d).isAfter(latest, 'day') || moment(d).isBefore('2000-01-01', 'day')}
            />
          </Field>
        </FormStep>

        <FormStep no={2} done={transfer ? !!toAccountId : !!categoryId && !!accountId} title={t(transfer ? 'mnyStepTransfer' : 'mnyStepWhere')} hint={t(transfer ? 'mnyStepTransferHint' : 'mnyStepWhereHint')}
          note={rate ? <><i className="fa-solid fa-right-left" /> {rate}</> : undefined}
        >
          <Field label={fromLabel} required>
            <AccountPicker options={accountOptions.filter((o) => o.account.active || o.value === entry?.account_id)} value={accountId} onChange={changeAccount} />
          </Field>
          {transfer ? (
            <Field label={t('mnyTransferTo')} required hint={toOptions.length ? undefined : t('mnyNeedTwoAccounts')}>
              <AccountPicker options={toOptions} value={toAccountId} onChange={changeToAccount} disabled={!toOptions.length} />
            </Field>
          ) : (
            <Field label={t('mnyCategory')} required hint={t('mnyCategoryInApp')}>
              {!categoryData ? <Loader size="xs" /> : <CategoryPicker options={categoryOptions} value={categoryId} onChange={setCategoryId} />}
            </Field>
          )}
          {exchange && (
            <Field label={`${t('mnyAmountIn')} (${toCurrency})`} required hint={t('mnyExchangeHint')}>
              <AmountInput value={toAmount} onChange={setToAmount} currency={toCurrency!} />
            </Field>
          )}
        </FormStep>

        <FormStep no={3} done={!!note.trim() || !!photo || (!!entry?.has_photo && !removePhoto)} title={t('mnyStepNote')} hint={t('mnyStepNoteHint')}>
          <Field label={t('mnyNote')} wide>
            <Input as="textarea" rows={2} value={note} onChange={setNote} maxLength={NOTE_MAX}
              placeholder={t(transfer ? 'mnyNoteTransferPlaceholder' : 'mnyNotePlaceholder')}
            />
          </Field>
          <div className="is-wide acc-jr-file">
            <PhotoField entry={entry} file={photo} preview={preview} removed={removePhoto} onPick={pickPhoto} onClear={clearPhoto} />
          </div>
        </FormStep>
      </Form>
    </SettingModal>
  );
};

/**
 * ຟອມບັນຊີ: ປະເພດ (ເງິນສົດ / ທະນາຄານ / ກະເປົາເງິນ), ຊື່, ທະນາຄານ + ເລກບັນຊີ; ສະກຸນ ແລະ ຍອດເລີ່ມຕົ້ນ ຕັ້ງໄດ້ຕອນສ້າງເທົ່ານັ້ນ (ຄື api)
 */
const MoneyAccountForm = ({ account, onClose, onDelete }: { account?: MoneyAccount | null; onClose: () => void; onDelete?: (a: MoneyAccount) => void }) => {
  const t = useT();
  const editing = !!account;
  const { data: bankData } = useMoneyData<{ data: MoneyBank[] }>('/money/me/banks');
  const banks = bankData?.data ?? [];
  const [kind, setKind] = useState<MoneyAccountKind>(account?.kind ?? 'cash');
  const [name, setName] = useState(account?.name ?? '');
  const [bankId, setBankId] = useState<number | null>(account?.bank?._uuid ?? null);
  const [accountNo, setAccountNo] = useState(account?.account_no ?? '');
  const [currency, setCurrency] = useState<MoneyCurrency>(account?.currency ?? 'LAK');
  const [opening, setOpening] = useState<number | null>(account ? account.opening_balance : null);
  const [saving, setSaving] = useState(false);

  // ເລືອກທະນາຄານ ຕອນຊື່ຍັງຫວ່າງ / ຍັງເປັນຊື່ທະນາຄານເກົ່າ = ໃຊ້ຕົວຫຍໍ້ທະນາຄານເປັນຊື່
  const pickBank = (id: number) => {
    const before = banks.find((b) => b._uuid === bankId)?.abbr;
    const next = banks.find((b) => b._uuid === id);
    setBankId(id);
    if (next && (!name.trim() || name.trim() === before)) setName(next.abbr);
  };

  const bankOptions = banks.map((b) => ({ value: b._uuid, label: `${b.abbr} ${b.name}`, bank: b }));
  const byBank = new Map(bankOptions.map((o) => [o.value, o.bank]));
  const bankLine = (id: number) => {
    const b = byBank.get(id);
    return b && (
      <span className="my-money-opt">
        <AccountIcon kind="bank" logo={b.logo} />
        <b>{b.abbr}</b>
        <small>{b.name}</small>
      </span>
    );
  };
  const noValid = !accountNo.trim() || ACCOUNT_NO.test(accountNo.trim());
  const ready = !!name.trim() && (kind !== 'bank' || !!bankId) && noValid;

  const submit = async () => {
    if (!name.trim()) return Notific.warning('mnyNeedName');
    if (kind === 'bank' && !bankId) return Notific.warning('mnyNeedBank');
    if (!noValid) return Notific.warning('mnyBadAccountNo');
    const body: Record<string, unknown> = { name: name.trim(), kind, bank_id: kind === 'bank' ? bankId : null, account_no: accountNo.trim() };
    if (!editing) Object.assign(body, { currency, opening_balance: roundTo(opening ?? 0, currency) });
    try {
      setSaving(true);
      const res = account ? await putApi(`/money/me/accounts/${idOf(account)}`, body) : await postApi('/money/me/accounts', body);
      Notific.success(res.data?.message ?? t('saveSuccessDone'));
      moneyChanged();
      onClose();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingModal title={t(editing ? 'mnyEditAccount' : 'mnyNewAccount')} hint={t('mnyAccountFormHint')} icon={ACCOUNT_KIND_ICON[kind]} saving={saving} onClose={onClose} onSubmit={submit}
      wide keyboard={false} className="is-steps my-money-form" submit={{ label: t(editing ? 'mnySaveEdit' : 'save'), icon: 'fa-check', disabled: !ready }}
      onDelete={account && onDelete ? () => onDelete(account) : undefined}
    >
      <Form fluid>
        <FormStep no={1} done={!!name.trim() && (kind !== 'bank' || !!bankId)} title={t('mnyStepAccount')} hint={t('mnyStepAccountHint')}>
          <ChoiceTiles<MoneyAccountKind> className="is-wide" label={t('mnyAccountKind')} value={kind} onChange={setKind}
            options={(['cash', 'bank', 'wallet'] as MoneyAccountKind[]).map((k) => ({ value: k, label: t(ACCOUNT_KIND_LABELS[k]), icon: ACCOUNT_KIND_ICON[k], hint: t(`${ACCOUNT_KIND_LABELS[k]}Hint`) }))}
          />
          {kind === 'bank' && (
            <Field label={t('mnyBank')} required>
              <SelectPicker block cleanable={false} searchable={bankOptions.length > 8} placeholder={t('mnyPickBank')} data={bankOptions} value={bankId}
                onChange={(v) => v !== null && pickBank(v)} popupClassName="acc-book-menu my-money-menu" locale={{ searchPlaceholder: t('search') }}
                renderOption={(_, item) => bankLine(item.value as number)} renderValue={(v) => bankLine(v)}
              />
            </Field>
          )}
          <Field label={t('mnyAccountName')} required wide={kind !== 'bank'}>
            <Input value={name} onChange={setName} maxLength={NAME_MAX} placeholder={t(kind === 'cash' ? 'mnyNameCashPlaceholder' : kind === 'bank' ? 'mnyNameBankPlaceholder' : 'mnyNameWalletPlaceholder')} />
          </Field>
          {kind !== 'cash' && (
            <Field label={t('mnyAccountNo')} wide={kind === 'wallet'} hint={noValid ? undefined : t('mnyBadAccountNo')}>
              <Input value={accountNo} onChange={setAccountNo} maxLength={30} placeholder="XXX-XXXX-XXXXX" />
            </Field>
          )}
        </FormStep>

        <FormStep no={2} done title={t('mnyStepOpening')} hint={t(editing ? 'mnyOpeningLocked' : 'mnyStepOpeningHint')}>
          {editing ? (
            <>
              <Field label={t('mnyCurrency')}><div className="my-readonly">{t(CURRENCY_LABEL[currency])} ({currency})</div></Field>
              <Field label={t('mnyOpening')}><div className="my-readonly">{moneyText(account!.opening_balance, currency)}</div></Field>
            </>
          ) : (
            <>
              <ChoiceTiles<MoneyCurrency> label={t('mnyCurrency')} value={currency} onChange={(c) => { setCurrency(c); if (opening !== null) setOpening(roundTo(opening, c)); }}
                options={CURRENCY_ORDER.map((c) => ({ value: c, label: `${CURRENCY[c].symbol} ${t(CURRENCY_LABEL[c])}` }))}
              />
              <Field label={t('mnyOpening')} hint={t('mnyOpeningHint')}>
                <AmountInput value={opening} onChange={setOpening} currency={currency} />
              </Field>
            </>
          )}
        </FormStep>
      </Form>
    </SettingModal>
  );
};

/**
 * ການກະທຳທັງໝົດຂອງໜ້າເງິນ (ເພີ່ມ / ແກ້ໄຂ / ລຶບ ລາຍການ ແລະ ບັນຊີ + ລາຍລະອຽດລາຍການ) — ໜ້າໃດກໍ່ໃຊ້ໄດ້: ສົ່ງບັນຊີທີ່ໂຫຼດແລ້ວ,
 * ວາງ `forms` ໄວ້ໃນໜ້າ. ຍັງບໍ່ມີບັນຊີ = ເປີດຟອມບັນຊີກ່ອນ (ຄື app)
 */
export const useMoneyActions = (accounts: MoneyAccount[] | null | undefined) => {
  const t = useT();
  const [detail, setDetail] = useState<MoneyEntry | null>(null);
  const [entryForm, setEntryForm] = useState<{ entry?: MoneyEntry; kind?: MoneyEntryKind; accountId?: number | null } | null>(null);
  const [accountForm, setAccountForm] = useState<{ account?: MoneyAccount } | null>(null);
  const list = accounts ?? [];

  const addEntry = (kind: MoneyEntryKind = 'expense', accountId?: number | null) => {
    if (!accounts) return;
    if (!list.length) {
      Notific.warning('mnyAccountFirst');
      setAccountForm({});
      return;
    }
    setEntryForm({ kind, accountId });
  };
  const editEntry = (entry: MoneyEntry) => {
    setDetail(null);
    setEntryForm({ entry });
  };
  const deleteEntry = (entry: MoneyEntry) => Notific.confirm(`${t('mnyDeleteEntryConfirm')} "${entryTitle(entry, t)} ${entryAmount(entry)}"?`, async () => {
    try {
      const res = await deleteApi(`/money/me/entries/${idOf(entry)}`);
      Notific.success(res.data?.message ?? t('deleteDataSuccess'));
      setDetail(null);
      moneyChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });
  const deleteAccount = (account: MoneyAccount) => Notific.confirm(`${t('mnyDeleteAccountConfirm')} "${account.name}"? ${t('mnyDeleteAccountNote')}`, async () => {
    try {
      const res = await deleteApi(`/money/me/accounts/${idOf(account)}`);
      Notific.success(res.data?.message ?? t('deleteDataSuccess'));
      setAccountForm(null);
      moneyChanged();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });

  const forms = (
    <>
      {detail && <EntryModal entry={detail} onClose={() => setDetail(null)} onEdit={editEntry} onDelete={deleteEntry} />}
      {entryForm && accounts && <MoneyEntryForm {...entryForm} accounts={list} onClose={() => setEntryForm(null)} />}
      {accountForm && <MoneyAccountForm account={accountForm.account} onClose={() => setAccountForm(null)} onDelete={deleteAccount} />}
    </>
  );

  return {
    forms,
    openEntry: setDetail,
    addEntry,
    editEntry,
    addAccount: () => setAccountForm({}),
    editAccount: (account: MoneyAccount) => setAccountForm({ account }),
    deleteAccount,
  };
};

/** ປຸ່ມບັນທຶກ 3 ແບບ (ຄືເມນູ + ຂອງ app): ລົງລາຍຈ່າຍ, ລົງລາຍຮັບ, ໂອນເງິນ */
export const AddEntryButtons = ({ onAdd, accountId }: { onAdd: (kind: MoneyEntryKind, accountId?: number | null) => void; accountId?: number | null }) => {
  const t = useT();
  return (
    <div className="my-money-add">
      <button type="button" className="acc-rp-btn is-primary" onClick={() => onAdd('expense', accountId)}><i className={`fa-solid ${KIND_ICON.expense}`} /> {t('mnyAddExpense')}</button>
      <button type="button" className="acc-rp-btn my-money-add-income" onClick={() => onAdd('income', accountId)}><i className={`fa-solid ${KIND_ICON.income}`} /> {t('mnyAddIncome')}</button>
      <button type="button" className="acc-rp-btn" onClick={() => onAdd('transfer', accountId)}><i className={`fa-solid ${KIND_ICON.transfer}`} /> {t('mnyAddTransfer')}</button>
    </div>
  );
};
