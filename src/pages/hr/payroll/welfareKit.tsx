import { useEffect, useRef, useState } from 'react';
import { Checkbox, DatePicker, Form, NumberInput, Schema } from 'rsuite';
import type { FormInstance } from 'rsuite';
import moment from 'moment';
import { deleteApi, getApi, postApi, putApi } from '../../../utils/configApi';
import { getErrorMessage } from '../../../utils/useCRUD';
import { Notific } from '../../../utils/Notification';
import { canEdit } from '../../../utils/localStorage';
import { InputField } from '../../../utils/inputFields';
import { createModel, requiredField } from '../../../utils/validate';
import { useLangField, useT } from '../../../context/LanguageContext';
import { ChoiceTiles, PickerField, SettingModal } from '../../account/setting/settingKit';
import { runSave, toApiDate } from '../../account/setting/settingApi';
import { payCurrencyAt, payMoney, usePayMoney, type PayCurrency, type PayCurrencyInfo } from './payrollApi';
import { PayCurrencyNote } from './payCurrencyKit';

/**
 * ສະຫວັດດີການ — api-bansi /welfare/* (ສະເພາະຜູ້ມີສິດເມນູເງິນເດືອນ). ລາຍການມາຈາກເຈົ້າຂອງລະບົບ (ບໍລິສັດເພີ່ມ/ແກ້ບໍ່ໄດ້);
 * ບໍລິສັດຕັ້ງຍອດຕໍ່ເດືອນໃຫ້ແຕ່ລະຄົນ (ມີວັນເລີ່ມມີຜົນ) — ໃບເງິນເດືອນລວມໃຫ້ເອງຄືເງິນອຸດໜູນລາຍເດືອນ.
 * ລາຍການທີ່ມີ grp ດຽວກັນ (ເຊັ່ນ ຄ່າໂຮງຮຽນລູກ 1 / 2 / 3 ຄົນ) ໄດ້ອັນດຽວ
 */
export type WelfareItem = {
  _uuid: number;
  name_la: string;
  name_en: string | null;
  name_cn: string | null;
  grp: string | null;
  taxable: number;
  in_sso: number;
  sort: number;
};

/** ຍອດທີ່ໃຊ້ຢູ່ມື້ນີ້ຂອງ 1 ລາຍການ */
export type WelfareNow = { amount: number; row_id: number; start_date: string; end_date: string | null };
export type CurrentWelfare = WelfareNow & { item_id: number };
export type WelfareRow = {
  _uuid: number; item_id: number; amount: number; start_date: string; end_date: string | null; note: string | null;
  name_la: string; name_en: string | null; name_cn: string | null; grp: string | null;
  /** ສະກຸນຂອງແຖວ (ສະກຸນເງິນເດືອນຂອງຄົນໃນວັນເລີ່ມ) */
  currency?: PayCurrency;
};

/** 1 ຖັນຂອງຕາຕະລາງ = 1 ລາຍການ ຫຼື 1 ກຸ່ມ (ເລືອກໄດ້ອັນດຽວ) */
export type WelfareColumn = { key: string; grp: string | null; items: WelfareItem[] };

const day = (value: string | null) => (value ? moment(value).format('DD/MM/YYYY') : '');

// ລາຍການປ່ຽນໄດ້ສະເພາະເຈົ້າຂອງລະບົບ (ໃນຖານຂໍ້ມູນ) — ໂຫຼດເທື່ອດຽວຕໍ່ການເປີດໜ້າ
let itemsCache: Promise<WelfareItem[]> | null = null;
const loadWelfareItems = () => {
  itemsCache ??= getApi('/welfare/item/fetch')
    .then((res) => (res.data?.data ?? []) as WelfareItem[])
    .catch((error) => {
      itemsCache = null;
      throw error;
    });
  return itemsCache;
};
/** ໜ້າສະຫວັດດີການໄດ້ລາຍການໃໝ່ມາພ້ອມ overview — ໃຊ້ແທນ cache */
export const primeWelfareItems = (items: WelfareItem[]) => {
  itemsCache = Promise.resolve(items);
};

export const useWelfareItems = () => {
  const [items, setItems] = useState<WelfareItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    loadWelfareItems().then((list) => alive && setItems(list)).catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, []);
  return items;
};

/** ລາຍການ → ຖັນ (ລາຍການໃນກຸ່ມດຽວກັນລວມເປັນຖັນດຽວ ຢູ່ບ່ອນຂອງລາຍການທຳອິດ) */
export const welfareColumns = (items: WelfareItem[]): WelfareColumn[] => {
  const columns: WelfareColumn[] = [];
  const groups = new Map<string, WelfareColumn>();
  for (const item of items) {
    if (!item.grp) {
      columns.push({ key: `i${item._uuid}`, grp: null, items: [item] });
      continue;
    }
    let column = groups.get(item.grp);
    if (!column) {
      column = { key: `g${item.grp}`, grp: item.grp, items: [] };
      groups.set(item.grp, column);
      columns.push(column);
    }
    column.items.push(item);
  }
  return columns;
};

/** ລາຍການດຽວກັນ + ລາຍການອື່ນໃນກຸ່ມ */
export const columnOf = (items: WelfareItem[], itemId: number) => {
  const item = items.find((x) => x._uuid === itemId);
  return item?.grp ? items.filter((x) => x.grp === item.grp) : item ? [item] : [];
};

/**
 * ຊື່ລາຍການຕາມພາສາ — short = ຕັດຊື່ກຸ່ມອອກ (ໃນຕາລາງ / ຕົວເລືອກຂອງກຸ່ມ): "ຄ່າໂຮງຮຽນລູກ (2 ຄົນ)" → "2 ຄົນ"
 */
export const useWelfareName = () => {
  const lf = useLangField();
  return (item: Pick<WelfareItem, 'name_la' | 'name_en' | 'name_cn' | 'grp'>, short = false) => {
    const name = lf(item as Record<string, unknown>, 'name');
    if (!short || !item.grp || !name.startsWith(item.grp)) return name;
    const rest = name.slice(item.grp.length).trim().replace(/^[-–:·(]\s*/, '').replace(/\s*\)$/, '').trim();
    return rest || name;
  };
};

/** ຫົວຖັນ: ຊື່ກຸ່ມ ຫຼື ຊື່ລາຍການ */
export const useColumnLabel = () => {
  const name = useWelfareName();
  return (column: WelfareColumn) => column.grp ?? name(column.items[0]);
};

/** ອາກອນ / ປກສ ຂອງລາຍການ (ສະແດງສະເພາະທີ່ຍົກເວັ້ນ) */
export const WelfareFlags = ({ item }: { item: Pick<WelfareItem, 'taxable' | 'in_sso'> }) => {
  const t = useT();
  if (item.taxable && item.in_sso) return null;
  return (
    <span className="wf-flags">
      {!item.taxable && <em>{t('alUntaxedShort')}</em>}
      {!item.in_sso && <em>{t('alNoSsoShort')}</em>}
    </span>
  );
};

const { NumberType, DateType } = Schema.Types;

/**
 * ຕັ້ງ / ປ່ຽນ / ຢຸດ ສະຫວັດດີການຂອງ 1 ຄົນ. items = ລາຍການທີ່ເລືອກໄດ້: 1 ລາຍການ, ກຸ່ມ (ກ່ອງເລືອກ) ຫຼື ຫຼາຍລາຍການ (dropdown);
 * current = ຍອດທີ່ໃຊ້ຢູ່ (ມີ = ເລືອກ ຢຸດຈ່າຍ ໄດ້); pay = ສະກຸນເງິນເດືອນຂອງຄົນ (ຍອດເປັນສະກຸນຂອງວັນເລີ່ມ)
 */
export const WelfareModal = ({ employeeId, employeeName, items, current, pay, onClose, onSaved }: {
  employeeId: number;
  employeeName: string;
  items: WelfareItem[];
  current?: CurrentWelfare | null;
  pay?: PayCurrencyInfo | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const name = useWelfareName();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<'set' | 'stop'>('set');
  const [inputs, setInputs] = useState<any>({
    item_id: current?.item_id ?? (items.length === 1 ? items[0]._uuid : null),
    amount: current?.amount ?? null,
    start_date: moment().startOf('month').toDate(),
    end_date: (current?.end_date ? moment(current.end_date) : moment().endOf('month')).toDate(),
    note: '',
  });
  const grp = items.length > 1 && items.every((x) => x.grp && x.grp === items[0].grp) ? items[0].grp : null;
  const single = items.length === 1 ? items[0] : null;
  const stopping = mode === 'stop' && !!current;
  const fx = usePayMoney(payCurrencyAt(pay, toApiDate(inputs.start_date)));
  const model = createModel<any>(stopping
    ? { end_date: DateType().isRequired(t('selectRequired')) }
    : {
      item_id: requiredField(t('selectRequired'), 'number'),
      amount: NumberType().isRequired(t('wfAmountRequired')).min(0.01, t('wfAmountPositive')),
      start_date: DateType().isRequired(t('selectRequired')),
    });

  const submit = async () => {
    if (!formRef.current?.check()) return;
    const ok = await runSave(() => (stopping
      ? putApi(`/welfare/employee/end/${btoa(String(current!.row_id))}`, { end_date: toApiDate(inputs.end_date) })
      : postApi(`/welfare/employee/${btoa(String(employeeId))}`, {
        item_id: inputs.item_id, amount: Number(inputs.amount), start_date: toApiDate(inputs.start_date), note: inputs.note,
      })), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={single ? name(single) : grp ?? t('wfSet')} hint={employeeName} icon="fa-hand-holding-heart" saving={saving}
      onClose={onClose} onSubmit={submit} submit={stopping ? { label: t('wfModeStop'), icon: 'fa-stop', danger: true } : undefined}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <div className="acc-book-grid">
          {current && (
            <ChoiceTiles<'set' | 'stop'>
              className="is-wide"
              label={t('wfAction')}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'set', label: t('wfModeSet'), icon: 'fa-pen', hint: t('wfModeSetHint') },
                { value: 'stop', label: t('wfModeStop'), icon: 'fa-stop', hint: t('wfModeStopHint') },
              ]}
            />
          )}
          {stopping ? (
            <>
              <InputField name="end_date" label={t('wfPayUntil')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false} />
              <p className="is-wide hr-note"><i className="fa-solid fa-circle-info" /> {t('wfStopHint')}</p>
            </>
          ) : (
            <>
              {grp ? (
                <ChoiceTiles<number>
                  className="is-wide"
                  label={t('wfVariant')}
                  value={inputs.item_id}
                  onChange={(id) => setInputs((prev: any) => ({ ...prev, item_id: id }))}
                  options={items.map((x) => ({ value: x._uuid, label: name(x, true) }))}
                />
              ) : !single && (
                <div className="is-wide">
                  <PickerField name="item_id" label={t('wfItem')} data={items.map((x) => ({ value: x._uuid, label: name(x) }))}
                    placeholder={t('select')} cleanable={false}
                  />
                </div>
              )}
              <InputField name="amount" label={t('wfAmount')} accepter={NumberInput} formatter={fx.formatter} controls={false} prefix={fx.symbol} suffix={fx.cur.code} />
              <InputField name="start_date" label={t('alStartDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false} />
              <div className="is-wide">
                <InputField name="note" label={t('attNote')} required={false} />
              </div>
              <p className="is-wide hr-note">
                <i className="fa-solid fa-circle-info" /> {grp ? `${t('wfGroupHint')}. ` : ''}{t('wfSetHint')}
              </p>
              <PayCurrencyNote info={pay} className="is-wide hr-note is-warn" />
            </>
          )}
        </div>
      </Form>
    </SettingModal>
  );
};

type Pick1 = { item_id: number | null; amount: number | null };

/**
 * ເພີ່ມສະຫວັດດີການໃຫ້ 1 ຄົນ ຫຼາຍລາຍການເທື່ອດຽວ — ລາຍການທີ່ຍັງບໍ່ໄດ້ຮັບເປັນລາຍການຕິກ; ຕິກ = ເປີດຊ່ອງປ້ອນຍອດ
 * (ກຸ່ມ = ເລືອກຈຳນວນກ່ອນ). ວັນເລີ່ມ ແລະ ໝາຍເຫດ ໃຊ້ຮ່ວມກັນ; ບັນທຶກເທື່ອດຽວ (api ບັນທຶກທັງໝົດ ຫຼື ບໍ່ບັນທຶກເລີຍ)
 */
export const WelfareAddModal = ({ employeeId, employeeName, items, pay, onClose, onSaved }: {
  employeeId: number;
  employeeName: string;
  /** ລາຍການທີ່ເພີ່ມໄດ້ (ກຸ່ມມາທັງກຸ່ມ) */
  items: WelfareItem[];
  pay?: PayCurrencyInfo | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const t = useT();
  const name = useWelfareName();
  const columnLabel = useColumnLabel();
  const formRef = useRef<FormInstance>(null);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);
  const [picked, setPicked] = useState<Record<string, Pick1>>({});
  const [inputs, setInputs] = useState<any>({ start_date: moment().startOf('month').toDate(), note: '' });
  const columns = welfareColumns(items);
  const fx = usePayMoney(payCurrencyAt(pay, toApiDate(inputs.start_date)));
  const model = createModel<any>({ start_date: DateType().isRequired(t('selectRequired')) });
  const chosen = columns.filter((c) => picked[c.key]);
  const total = chosen.reduce((n, c) => n + (Number(picked[c.key].amount) || 0), 0);

  const problem = (c: WelfareColumn) => {
    const p = picked[c.key];
    if (!p) return null;
    if (!p.item_id) return t('wfPickVariant');
    return Number(p.amount) > 0 ? null : t('wfAmountRequired');
  };
  const toggle = (c: WelfareColumn, on: boolean) => setPicked((prev) => {
    const next = { ...prev };
    if (on) next[c.key] = { item_id: c.items.length === 1 ? c.items[0]._uuid : null, amount: null };
    else delete next[c.key];
    return next;
  });
  const patch = (c: WelfareColumn, value: Partial<Pick1>) => setPicked((prev) => ({ ...prev, [c.key]: { ...prev[c.key], ...value } }));

  const submit = async () => {
    setTried(true);
    if (!formRef.current?.check() || !chosen.length || chosen.some(problem)) return;
    const ok = await runSave(() => postApi(`/welfare/employee/${btoa(String(employeeId))}`, {
      items: chosen.map((c) => ({ item_id: picked[c.key].item_id, amount: Number(picked[c.key].amount) })),
      start_date: toApiDate(inputs.start_date),
      note: inputs.note,
    }), setSaving);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  return (
    <SettingModal title={t('wfAdd')} hint={employeeName} icon="fa-hand-holding-heart" saving={saving} onClose={onClose} onSubmit={submit}
      keyboard={false} submit={{ label: chosen.length ? `${t('save')} (${chosen.length})` : t('save'), disabled: !chosen.length }}
    >
      <Form fluid ref={formRef} model={model} formValue={inputs} onChange={setInputs}>
        <div className="acc-book-grid">
          <div className="is-wide wf-picks" role="group" aria-label={t('wfItem')}>
            <p className="wf-picks-head"><i className="fa-solid fa-list-check" /> {t('wfPickHint')}</p>
            {columns.map((c) => {
              const p = picked[c.key];
              const error = tried && problem(c);
              return (
                <div key={c.key} className={`wf-pick${p ? ' is-on' : ''}${error ? ' is-error' : ''}`}>
                  <Checkbox className="wf-pick-check" checked={!!p} onChange={(_, on) => toggle(c, on)}>
                    <b>{columnLabel(c)}</b>
                    {c.grp && <small>{t('wfVariant')}</small>}
                    <WelfareFlags item={c.items[0]} />
                  </Checkbox>
                  {p && (
                    <div className="wf-pick-body">
                      {c.items.length > 1 && (
                        <span className="wf-pick-variants" role="radiogroup" aria-label={columnLabel(c)}>
                          {c.items.map((x) => (
                            <button key={x._uuid} type="button" role="radio" aria-checked={p.item_id === x._uuid}
                              className={`acc-type-chip is-violet${p.item_id === x._uuid ? ' is-active' : ''}`}
                              onClick={() => patch(c, { item_id: x._uuid })}
                            >
                              {name(x, true)}
                            </button>
                          ))}
                        </span>
                      )}
                      <NumberInput className="wf-pick-amount" autoFocus={c.items.length === 1} value={p.amount ?? ''} formatter={fx.formatter}
                        controls={false} prefix={fx.symbol} suffix={fx.cur.code} placeholder={t('wfAmount')}
                        onChange={(v) => patch(c, { amount: v === '' || v === null ? null : Number(String(v).replace(/,/g, '')) })}
                      />
                    </div>
                  )}
                  {error && <small className="wf-pick-error"><i className="fa-solid fa-circle-exclamation" /> {error}</small>}
                </div>
              );
            })}
            {tried && !chosen.length && <small className="wf-pick-error"><i className="fa-solid fa-circle-exclamation" /> {t('wfPickNone')}</small>}
            {!!chosen.length && (
              <p className="wf-picks-total">
                <span>{t('wfMonthlyTotal')} · {chosen.length} {t('wfItemsCount')}</span>
                <b>{fx.money(total)}</b>
              </p>
            )}
          </div>
          <InputField name="start_date" label={t('alStartDate')} accepter={DatePicker} oneTap format="dd/MM/yyyy" block cleanable={false} />
          <InputField name="note" label={t('attNote')} required={false} />
          <p className="is-wide hr-note"><i className="fa-solid fa-circle-info" /> {t('wfSetHint')}</p>
          <PayCurrencyNote info={pay} className="is-wide hr-note is-warn" />
        </div>
      </Form>
    </SettingModal>
  );
};

/**
 * ສະຫວັດດີການຂອງພະນັກງານ (ລາຍລະອຽດພະນັກງານ — ສະເພາະຜູ້ມີສິດເງິນເດືອນ): ທີ່ໃຊ້ຢູ່ມື້ນີ້ + ປະຫວັດ (ຢຸດ / ລຶບ).
 * ລະບົບຍັງບໍ່ມີລາຍການ ແລະ ຄົນນີ້ບໍ່ເຄີຍມີ = ບໍ່ສະແດງ
 */
export const WelfareSection = ({ employeeId, employeeName }: { employeeId: number; employeeName: string }) => {
  const t = useT();
  const name = useWelfareName();
  const items = useWelfareItems();
  // current = ຍອດຂອງສະກຸນປັດຈຸບັນເທົ່ານັ້ນ (api ກັ່ນແລ້ວ); history ມີສະກຸນຂອງແຕ່ລະແຖວ
  const [data, setData] = useState<{ current: CurrentWelfare[]; history: WelfareRow[] } & PayCurrencyInfo | null>(null);
  const fx = usePayMoney(data?.currency);
  const [editing, setEditing] = useState<{ items: WelfareItem[]; current: CurrentWelfare | null } | null>(null);
  const load = () => getApi(`/welfare/employee/${btoa(String(employeeId))}`).then((res) => setData(res.data)).catch(() => setData(null));
  useEffect(() => {
    load();
  }, [employeeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const end = (row: WelfareRow) => Notific.confirm(`${t('wfEndConfirm')} ${name(row)}`, async () => {
    try {
      await putApi(`/welfare/employee/end/${btoa(String(row._uuid))}`, { end_date: moment().endOf('month').format('YYYY-MM-DD') });
      Notific.success('saveSuccessDone');
      load();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });
  const remove = (row: WelfareRow) => Notific.confirm(`${t('wfDeleteConfirm')} ${name(row)}`, async () => {
    try {
      await deleteApi(`/welfare/employee/row/${btoa(String(row._uuid))}`);
      Notific.success('acsDeleted');
      load();
    } catch (error) {
      Notific.error(getErrorMessage(error));
    }
  });

  if (!data || !items || (!items.length && !data.history.length)) return null;
  // ເພີ່ມໃໝ່: ສະເພາະລາຍການ / ກຸ່ມທີ່ຍັງບໍ່ໄດ້ຮັບ (ປ່ຽນອັນທີ່ມີ = ປຸ່ມແກ້ໄຂຂອງມັນ)
  const held = new Set(data.current.flatMap((c) => columnOf(items, c.item_id).map((x) => x._uuid)));
  const addable = items.filter((x) => !held.has(x._uuid));
  const total = data.current.reduce((n, c) => n + c.amount, 0);
  const today = moment().format('YYYY-MM-DD');
  return (
    <section className="hr-profile-block al-section wf-section">
      <header>
        <h6><i className="fa-solid fa-hand-holding-heart" /> {t('wfTitle')}</h6>
        {canEdit && !!addable.length && (
          <button type="button" className="acc-rp-btn" onClick={() => setEditing({ items: addable, current: null })}>
            <i className="fa-solid fa-plus" /> {t('wfAdd')}
          </button>
        )}
      </header>
      <PayCurrencyNote info={data} className="hr-note" />
      {!data.current.length ? (
        <p className="al-empty">{t('wfNone')}</p>
      ) : (
        <ul className="al-current">
          {data.current.map((c) => {
            const item = items.find((x) => x._uuid === c.item_id);
            return (
              <li key={c.item_id}>
                <span>
                  <b>{item ? name(item) : ''}</b>
                  <small>
                    {t('alStartDate')} {day(c.start_date)}{c.end_date ? ` – ${day(c.end_date)}` : ''}
                    {item && <WelfareFlags item={item} />}
                  </small>
                </span>
                <em>{fx.money(c.amount)} / {t('alMonth')}</em>
                {canEdit && item && (
                  <button type="button" className="acc-gl-act" title={t('edit')} onClick={() => setEditing({ items: columnOf(items, c.item_id), current: c })}>
                    <i className="fa-solid fa-pen" />
                  </button>
                )}
              </li>
            );
          })}
          {data.current.length > 1 && <li className="al-total"><span>{t('wfMonthlyTotal')}</span><em>{fx.money(total)}</em></li>}
        </ul>
      )}
      {!!data.history.length && (
        <details className="al-history">
          <summary>{t('wfHistory')} ({data.history.length})</summary>
          <ul>
            {data.history.map((row) => (
              <li key={row._uuid} className={row.end_date && row.end_date < today ? 'is-ended' : ''}>
                <span>{name(row)} · {payMoney(row.amount, row.currency ?? fx.cur)} / {t('alMonth')}</span>
                <small>{day(row.start_date)} – {row.end_date ? day(row.end_date) : t('alOngoing')}{row.note ? ` · ${row.note}` : ''}</small>
                {canEdit && !row.end_date && (
                  <button type="button" className="acc-gl-act" title={t('alEnd')} onClick={() => end(row)}><i className="fa-solid fa-stop" /></button>
                )}
                {canEdit && (
                  <button type="button" className="acc-gl-act is-danger" title={t('delete')} onClick={() => remove(row)}><i className="fa-solid fa-trash" /></button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {editing && (editing.current ? (
        <WelfareModal employeeId={employeeId} employeeName={employeeName} items={editing.items} current={editing.current} pay={data}
          onClose={() => setEditing(null)} onSaved={load}
        />
      ) : (
        <WelfareAddModal employeeId={employeeId} employeeName={employeeName} items={editing.items} pay={data}
          onClose={() => setEditing(null)} onSaved={load}
        />
      ))}
    </section>
  );
};
